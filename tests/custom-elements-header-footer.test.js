// @ts-check
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { join } = require('node:path');

const bundlePath = join(__dirname, '..', 'mpr-ui.js');

function createClassList() {
  const values = new Set();
  return {
    add: function add() {
      for (let index = 0; index < arguments.length; index += 1) {
        const entry = arguments[index];
        if (entry) values.add(String(entry));
      }
    },
    remove: function remove() {
      for (let index = 0; index < arguments.length; index += 1) {
        values.delete(String(arguments[index]));
      }
    },
    toggle: function toggle(className, force) {
      const name = String(className);
      if (force === undefined) {
        if (values.has(name)) {
          values.delete(name);
          return false;
        }
        values.add(name);
        return true;
      }
      if (force) {
        values.add(name);
        return true;
      }
      values.delete(name);
      return false;
    },
    contains: function contains(name) {
      return values.has(String(name));
    },
    toArray: function toArray() {
      return Array.from(values);
    },
  };
}

function createStubNode(options) {
  const config = Object.assign(
    { classList: false, attributes: false, textContent: '', supportsEvents: false },
    options || {},
  );
  const node = {
    textContent: config.textContent || '',
    innerHTML: config.innerHTML || '',
    children: [],
  };
  if (config.classList) {
    node.classList = createClassList();
  }
  if (config.attributes) {
    const attributes = {};
    node.attributes = attributes;
    node.setAttribute = function setAttribute(name, value) {
      attributes[name] = String(value);
    };
    node.getAttribute = function getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(attributes, name)
        ? attributes[name]
        : null;
    };
    node.removeAttribute = function removeAttribute(name) {
      delete attributes[name];
    };
    node.hasAttribute = function hasAttribute(name) {
      return Object.prototype.hasOwnProperty.call(attributes, name);
    };
  }
  node.appendChild = function appendChild(child) {
    this.children.push(child);
    return child;
  };
  node.insertBefore = function insertBefore(child, referenceNode) {
    if (!referenceNode) {
      this.children.unshift(child);
      return child;
    }
    const index = this.children.indexOf(referenceNode);
    if (index === -1) {
      this.children.push(child);
      return child;
    }
    this.children.splice(index, 0, child);
    return child;
  };
  node.clear = function clear() {
    this.children.length = 0;
    this.innerHTML = '';
    this.textContent = '';
  };
  if (config.supportsEvents) {
    const listeners = {};
    node.addEventListener = function addEventListener(type, handler) {
      const eventType = String(type);
      if (!listeners[eventType]) {
        listeners[eventType] = [];
      }
      if (listeners[eventType].indexOf(handler) === -1) {
        listeners[eventType].push(handler);
      }
    };
    node.removeEventListener = function removeEventListener(type, handler) {
      const eventType = String(type);
      if (!listeners[eventType]) {
        return;
      }
      listeners[eventType] = listeners[eventType].filter(function keep(entry) {
        return entry !== handler;
      });
    };
    node.dispatchEvent = function dispatchEvent(event) {
      const payload = event && typeof event === 'object' ? event : { type: '' };
      if (!payload.type) {
        payload.type = '';
      }
      payload.currentTarget = node;
      if (!payload.target) {
        payload.target = node;
      }
      const eventType = String(payload.type);
      const handlers = listeners[eventType] ? listeners[eventType].slice() : [];
      handlers.forEach(function invoke(handler) {
        handler.call(node, payload);
      });
      return handlers.length > 0;
    };
  }
  return node;
}

function createDocumentStub() {
  const elementsById = {};
  const headChildren = [];
  const documentElement = createStubNode({ attributes: true });
  const bodyElement = createStubNode({ attributes: true });
  const eventListeners = {};
  const documentStub = {
    __headChildren: headChildren,
    head: {
      appendChild: function appendChild(node) {
        if (node && node.id) {
          elementsById[node.id] = node;
        }
        headChildren.push(node);
        return node;
      },
    },
    body: bodyElement,
    documentElement: documentElement,
    hidden: false,
    hasFocus: function hasFocus() {
      return true;
    },
    createElement: function createElement(tagName) {
      const element = createStubNode({ attributes: true, supportsEvents: true });
      element.id = '';
      element.tagName = String(tagName || '').toUpperCase();
      element.style = {};
      element.styleSheet = null;
      element.onload = null;
      element.onerror = null;
      element.value = '';
      return element;
    },
    createTextNode: function createTextNode(text) {
      return { textContent: String(text) };
    },
    getElementById: function getElementById(id) {
      return elementsById[id] || null;
    },
    querySelector: function querySelector() {
      return null;
    },
    querySelectorAll: function querySelectorAll() {
      return [];
    },
    addEventListener: function addEventListener(type, handler) {
      const eventType = String(type);
      if (!eventListeners[eventType]) {
        eventListeners[eventType] = [];
      }
      if (eventListeners[eventType].indexOf(handler) === -1) {
        eventListeners[eventType].push(handler);
      }
    },
    removeEventListener: function removeEventListener(type, handler) {
      const eventType = String(type);
      if (!eventListeners[eventType]) {
        return;
      }
      eventListeners[eventType] = eventListeners[eventType].filter(function keep(entry) {
        return entry !== handler;
      });
    },
    dispatchEvent: function dispatchEvent(event) {
      const descriptor = event && event.type ? String(event.type) : '';
      const handlers = eventListeners[descriptor] ? eventListeners[descriptor].slice() : [];
      handlers.forEach(function invoke(handler) {
        handler.call(documentStub, event);
      });
      return handlers.length > 0;
    },
  };
  return documentStub;
}

function captureConsoleErrors() {
  const messages = [];
  const originalConsole = global.console || {};
  const originalError = originalConsole.error;
  if (!global.console) {
    global.console = {};
  }
  global.console.error = function error() {
    const parts = [];
    for (let index = 0; index < arguments.length; index += 1) {
      parts.push(String(arguments[index]));
    }
    messages.push(parts.join(' '));
  };
  return {
    messages,
    restore: function restore() {
      if (!global.console) {
        return;
      }
      if (originalError) {
        global.console.error = originalError;
        return;
      }
      delete global.console.error;
    },
  };
}

function createWindowEventTargetStub() {
  const eventListeners = {};
  return {
    addEventListener: function addEventListener(type, handler) {
      const eventType = String(type);
      if (!eventListeners[eventType]) {
        eventListeners[eventType] = [];
      }
      if (eventListeners[eventType].indexOf(handler) === -1) {
        eventListeners[eventType].push(handler);
      }
    },
    removeEventListener: function removeEventListener(type, handler) {
      const eventType = String(type);
      if (!eventListeners[eventType]) {
        return;
      }
      eventListeners[eventType] = eventListeners[eventType].filter(function keep(entry) {
        return entry !== handler;
      });
    },
    dispatchEvent: function dispatchEvent(event) {
      const descriptor = event && event.type ? String(event.type) : '';
      const handlers = eventListeners[descriptor] ? eventListeners[descriptor].slice() : [];
      handlers.forEach(function invoke(handler) {
        handler.call(this, event);
      }, this);
      return handlers.length > 0;
    },
  };
}

function resetEnvironment() {
  global.MutationObserver = class MutationObserverStub {
    observe() {}
    disconnect() {}
  };
  global.ResizeObserver = class ResizeObserverStub {
    observe() {}
    disconnect() {}
  };
  delete require.cache[bundlePath];
  delete global.MPRUI;
  delete global.window;
  delete global.localStorage;
  delete global.google;
  delete global.initAuthClient;
  delete global.getCurrentUser;
  delete global.requestNonce;
  delete global.exchangeGoogleCredential;
  delete global.setAuthTenantId;
  delete global.logout;
  Object.defineProperty(global, 'navigator', {
    configurable: true,
    writable: true,
    value: { locks: { request: async (_lockName, ...rest) => rest.at(-1)() } },
  });

  const definitions = new Map();
  global.customElements = {
    define: function define(name, ctor) {
      const normalized = String(name);
      if (definitions.has(normalized)) {
        throw new Error('duplicate custom element: ' + normalized);
      }
      definitions.set(normalized, ctor);
    },
    get: function get(name) {
      return definitions.get(String(name)) || null;
    },
  };

  function notifyObservedAttributeChange(instance, name, oldValue, newValue) {
    if (
      !instance ||
      typeof instance.attributeChangedCallback !== 'function' ||
      !instance.constructor ||
      !Array.isArray(instance.constructor.observedAttributes)
    ) {
      return;
    }
    if (instance.constructor.observedAttributes.indexOf(name) === -1) {
      return;
    }
    instance.attributeChangedCallback(name, oldValue, newValue);
  }

  global.HTMLElement = class HTMLElementShim {
    constructor() {
      this.attributes = {};
      this.dataset = {};
      this.classList = createClassList();
      this.__listeners = {};
      this.__mprConnected = false;
    }
    setAttribute(name, value) {
      const attrName = String(name);
      const normalized = String(value);
      const oldValue = Object.prototype.hasOwnProperty.call(this.attributes, attrName)
        ? this.attributes[attrName]
        : null;
      this.attributes[attrName] = normalized;
      if (attrName.indexOf('data-') === 0) {
        const datasetKey = attrName
          .slice(5)
          .replace(/-([a-z])/g, function convert(_, letter) {
            return letter.toUpperCase();
          });
        this.dataset[datasetKey] = normalized;
      }
      notifyObservedAttributeChange(this, attrName, oldValue, normalized);
    }
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(this.attributes, name)
        ? this.attributes[name]
        : null;
    }
    removeAttribute(name) {
      const attrName = String(name);
      const oldValue = this.getAttribute(attrName);
      delete this.attributes[attrName];
      if (attrName.indexOf('data-') === 0) {
        const datasetKey = attrName
          .slice(5)
          .replace(/-([a-z])/g, function convert(_, letter) {
            return letter.toUpperCase();
          });
        delete this.dataset[datasetKey];
      }
      notifyObservedAttributeChange(this, attrName, oldValue, null);
    }
    hasAttribute(name) {
      return Object.prototype.hasOwnProperty.call(this.attributes, String(name));
    }
    addEventListener(type, handler) {
      const eventType = String(type);
      if (!this.__listeners[eventType]) {
        this.__listeners[eventType] = [];
      }
      if (this.__listeners[eventType].indexOf(handler) === -1) {
        this.__listeners[eventType].push(handler);
      }
    }
    removeEventListener(type, handler) {
      const eventType = String(type);
      if (!this.__listeners[eventType]) {
        return;
      }
      this.__listeners[eventType] = this.__listeners[eventType].filter(function keep(entry) {
        return entry !== handler;
      });
    }
    dispatchEvent(event) {
      const descriptor = event && event.type ? String(event.type) : '';
      const handlers = this.__listeners[descriptor] ? this.__listeners[descriptor].slice() : [];
      handlers.forEach(function invoke(handler) {
        handler.call(this, event);
      }, this);
      return handlers.length > 0;
    }
  };

  global.document = createDocumentStub();
  global.CustomEvent = function CustomEvent(type, init) {
    this.type = type;
    this.detail = init && init.detail;
    this.bubbles = Boolean(init && init.bubbles);
  };
  global.fetch = function fetch() {
    return Promise.resolve({
      ok: true,
      json: function json() {
        return Promise.resolve({ nonce: 'test-nonce-token' });
      },
    });
  };
}

function loadLibrary() {
  require(bundlePath);
  // The bundle installs its namespace on a window that exists while it loads.
  global.window = createWindowEventTargetStub();
  return global.MPRUI;
}

function createSlotNode(text) {
  return {
    textContent: text,
    attributes: {},
    setAttribute: function setAttribute(name, value) {
      this.attributes[name] = String(value);
    },
    getAttribute: function getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(this.attributes, name)
        ? this.attributes[name]
        : null;
    },
  };
}

function attachHostApi(element, selectorMap, multiSelectorMap) {
  const dispatchedEvents = [];
  element.__dispatchedEvents = dispatchedEvents;

  element.innerHTML = '';
  element.querySelector = function querySelector(selector) {
    return selectorMap.has(selector) ? selectorMap.get(selector) : null;
  };
  element.__slotNodes = [];
  element.__slotMap = {};
  element.__setSlotNodes = function __setSlotNodes(slotEntries) {
    this.__slotNodes = [];
    this.__slotMap = {};
    Object.keys(slotEntries || {}).forEach(
      function assign(slotName) {
        this.__slotMap[slotName] = slotEntries[slotName].map(function wrap(node) {
          if (!node.setAttribute) {
            node.setAttribute = function setAttribute(name, value) {
              this.attributes = this.attributes || {};
              this.attributes[name] = String(value);
            };
          }
          if (!node.getAttribute) {
            node.getAttribute = function getAttribute(name) {
              return this.attributes && Object.prototype.hasOwnProperty.call(this.attributes, name)
                ? this.attributes[name]
                : null;
            };
          }
          node.setAttribute('slot', slotName);
          return node;
        });
        Array.prototype.push.apply(this.__slotNodes, this.__slotMap[slotName]);
      }.bind(this),
    );
  };
  element.querySelectorAll = function querySelectorAll(selector) {
    if (selector === '[slot]') {
      return this.__slotNodes.slice();
    }
    const slotMatch = selector && selector.match(/^\[slot="([^"]+)"\]$/);
    if (slotMatch) {
      const slotName = slotMatch[1];
      return this.__slotMap[slotName] ? this.__slotMap[slotName].slice() : [];
    }
    if (multiSelectorMap && multiSelectorMap.has(selector)) {
      const nodes = multiSelectorMap.get(selector);
      return nodes ? nodes.slice() : [];
    }
    return [];
  };
  element.dispatchEvent = function dispatchEvent(event) {
    const descriptor = event && event.type ? String(event.type) : '';
    dispatchedEvents.push({ type: descriptor, detail: event ? event.detail : undefined });
    if (typeof HTMLElement.prototype.dispatchEvent === 'function') {
      return HTMLElement.prototype.dispatchEvent.call(this, event);
    }
    return true;
  };
  return element;
}

function flushAsync() {
  return new Promise(function resolveLater(resolve) {
    setTimeout(resolve, 0);
  });
}

function createStorageStub(initialValues) {
  const values = new Map(Object.entries(initialValues || {}));
  return {
    getItem: function getItem(key) {
      const normalizedKey = String(key);
      return values.has(normalizedKey) ? values.get(normalizedKey) : null;
    },
    setItem: function setItem(key, value) {
      values.set(String(key), String(value));
    },
    removeItem: function removeItem(key) {
      values.delete(String(key));
    },
    clear: function clear() {
      values.clear();
    },
  };
}

function installStorageStub(initialValues) {
  const storage = createStorageStub(initialValues);
  Object.defineProperty(global, 'localStorage', {
    configurable: true,
    value: storage,
    writable: true,
  });
  return storage;
}

function createGoogleAuthConfig(overrides) {
  const settings = Object.assign(
    {
      tauthUrl: 'http://localhost:8080',
      tenantId: 'tenant-test',
      logoutPath: '/auth/logout',
      sessionPath: '/auth/session',
      googleClientId: 'test-google-client',
      googleLoginPath: '/auth/google',
      googleNoncePath: '/auth/nonce',
    },
    overrides || {},
  );
  return {
    tauthUrl: settings.tauthUrl,
    tenantId: settings.tenantId,
    logoutPath: settings.logoutPath,
    sessionPath: settings.sessionPath,
    providers: {
      google: {
        enabled: true,
        clientId: settings.googleClientId,
        loginPath: settings.googleLoginPath,
        noncePath: settings.googleNoncePath,
      },
      apple: { enabled: false },
      password: { enabled: false },
    },
  };
}

function createAppleAuthConfig(overrides) {
  const settings = Object.assign(
    {
      tauthUrl: 'https://auth.example.test',
      tenantId: 'tenant-test',
      logoutPath: '/auth/logout',
      sessionPath: '/auth/session',
      appleStartPath: '/auth/apple/start',
      appleReturnTo: 'current-url',
      appleLabel: 'Sign in with Apple',
    },
    overrides || {},
  );
  return {
    tauthUrl: settings.tauthUrl,
    tenantId: settings.tenantId,
    logoutPath: settings.logoutPath,
    sessionPath: settings.sessionPath,
    providers: {
      google: { enabled: false },
      apple: {
        enabled: true,
        startPath: settings.appleStartPath,
        returnTo: settings.appleReturnTo,
        label: settings.appleLabel,
      },
      password: { enabled: false },
    },
  };
}

function createBothAuthConfig(overrides) {
  const settings = Object.assign(
    {
      googleClientId: 'test-google-client',
      googleLoginPath: '/auth/google',
      googleNoncePath: '/auth/nonce',
      appleStartPath: '/auth/apple/start',
      appleReturnTo: 'current-url',
      appleLabel: 'Sign in with Apple',
    },
    overrides || {},
  );
  const config = createAppleAuthConfig(settings);
  config.providers.google = {
    enabled: true,
    clientId: settings.googleClientId,
    loginPath: settings.googleLoginPath,
    noncePath: settings.googleNoncePath,
  };
  return config;
}

function createPasswordAccountAuthConfig(overrides) {
  const config = createGoogleAuthConfig(overrides);
  config.providers.password = { enabled: true };
  config.password = {
    loginPath: '/auth/password/login',
    signupPath: '/auth/password/signup',
    verifyEmailPath: '/auth/password/verify-email',
    resetStartPath: '/auth/password/reset/start',
    resetCompletePath: '/auth/password/reset/complete',
  };
  config.account = {
    passwordChangePath: '/auth/account/password/change',
    passwordLinkStartPath: '/auth/account/password/link/start',
    passwordLinkVerifyPath: '/auth/account/password/link/verify',
    googleLinkPath: '/auth/account/google/link',
    unlinkPath: '/auth/account/unlink',
    disablePath: '/auth/account/disable',
  };
  return config;
}

function setGoogleAuthConfig(element, overrides) {
  const config = createGoogleAuthConfig(overrides);
  element.setAttribute('auth-config', JSON.stringify(config));
  return config;
}

function createHeaderElementHarness(options) {
  const settings = Object.assign({ includeInternalUserMenu: true }, options);
  const HeaderElement = global.customElements.get('mpr-header');
  assert.ok(HeaderElement, 'mpr-header is defined');

  const root = createStubNode({ classList: true, attributes: true });
  const brandLink = createStubNode({ attributes: true });
  const brandContainer = createStubNode();
  const nav = createStubNode({});
  const horizontalLinks = createStubNode({ attributes: true });
  const actions = createStubNode({});
  const authActionsHost = createStubNode({
    attributes: true,
    classList: true,
    supportsEvents: true,
  });
  const settingsButton = createStubNode({ attributes: true, supportsEvents: true });
  const userMenu = createStubNode({ attributes: true, supportsEvents: true });
  const authTransition = createStubNode({ attributes: true });
  const authTransitionTitle = createStubNode({});
  const authTransitionMessage = createStubNode({});

  const selectorMap = new Map([
    ['header.mpr-header', root],
    ['[data-mpr-header="brand"]', brandLink],
    ['.mpr-header__brand', brandContainer],
    ['[data-mpr-header="nav"]', nav],
    ['[data-mpr-header="horizontal-links"]', horizontalLinks],
    ['[data-mpr-header="auth-actions"]', authActionsHost],
    ['[data-mpr-header="settings-button"]', settingsButton],
    ['[data-mpr-header="auth-transition"]', authTransition],
    ['[data-mpr-header="auth-transition-title"]', authTransitionTitle],
    ['[data-mpr-header="auth-transition-message"]', authTransitionMessage],
    ['.mpr-header__actions', actions],
  ]);
  if (settings.includeInternalUserMenu) {
    selectorMap.set('[data-mpr-header="user-menu"]', userMenu);
  }

  const element = attachHostApi(new HeaderElement(), selectorMap);
  element.dataset = element.dataset || {};

  return {
    element,
    root,
    brandLink,
    brandContainer,
    nav,
    horizontalLinks,
    actions,
    authActionsHost,
    googleHost: authActionsHost,
    userMenu,
    authTransition,
    authTransitionTitle,
    authTransitionMessage,
    selectorMap,
  };
}

function createFooterElementHarness() {
  const FooterElement = global.customElements.get('mpr-footer');
  assert.ok(FooterElement, 'mpr-footer is defined');

  const root = createStubNode({ classList: true, attributes: true });
  root.getBoundingClientRect = function getBoundingClientRect() {
    return { x: 0, y: 0, width: 1024, height: 80 };
  };
  root.offsetHeight = 80;
  const inner = createStubNode({});
  const legal = createStubNode({});
  const brandContainer = createStubNode({});
  const prefix = createStubNode({});
  const themeToggleHost = createStubNode({ attributes: true });
  const privacyLink = createStubNode({ attributes: true });
  const horizontalLinks = createStubNode({ attributes: true });

  const stickySpacer = createStubNode({});
  stickySpacer.style = { height: '' };

  const selectorMap = new Map([
    ['footer[role="contentinfo"]', root],
    ['[data-mpr-footer="inner"]', inner],
    ['[data-mpr-footer="legal"]', legal],
    ['[data-mpr-footer="brand"]', brandContainer],
    ['[data-mpr-footer="horizontal-links"]', horizontalLinks],
    ['[data-mpr-footer="prefix"]', prefix],
    ['[data-mpr-footer="theme-toggle"]', themeToggleHost],
    ['[data-mpr-footer="privacy-link"]', privacyLink],
    ['[data-mpr-footer="sticky-spacer"]', stickySpacer],
  ]);

  root.querySelector = function query(selector) {
    return selectorMap.has(selector) ? selectorMap.get(selector) : null;
  };

  const element = attachHostApi(new FooterElement(), selectorMap);
  element.dataset = element.dataset || {};

  return {
    element,
    root,
    legal,
    brandContainer,
    prefix,
    privacyLink,
    horizontalLinks,
    selectorMap,
  };
}

function createThemeToggleElementHarness() {
  const ThemeToggleElement = global.customElements.get('mpr-theme-toggle');
  assert.ok(ThemeToggleElement, 'mpr-theme-toggle is defined');
  const control = createStubNode({ supportsEvents: true, attributes: true });
  const icon = createStubNode({});
  const selectorMap = new Map([
    ['[data-mpr-theme-toggle="control"]', control],
    ['[data-mpr-theme-toggle="icon"]', icon],
  ]);
  const element = attachHostApi(new ThemeToggleElement(), selectorMap);
  return { element, control };
}

function createLoginButtonHarness(googleStub) {
  const LoginButtonElement = global.customElements.get('mpr-login-button');
  assert.ok(LoginButtonElement, 'mpr-login-button is defined');
  const buttonHost = createStubNode({ attributes: true, supportsEvents: true });
  buttonHost.setAttribute = function setAttribute(name, value) {
    this.attributes = this.attributes || {};
    this.attributes[name] = String(value);
  };
  buttonHost.querySelector = function querySelector() {
    return null;
  };
  const selectorMap = new Map([['[data-mpr-login="auth-actions"]', buttonHost]]);
  const element = attachHostApi(new LoginButtonElement(), selectorMap);
  const renderCalls = [];
  googleStub.accounts.id.renderButton = function renderButton(target, config) {
    renderCalls.push({ target, config });
  };
  return { element, buttonHost, renderCalls };
}

function attachChildTreeApi(element) {
  element.children = [];
  element.childNodes = element.children;
  element.appendChild = function appendChild(child) {
    this.children.push(child);
    return child;
  };
  element.clear = function clear() {
    this.children.length = 0;
    this.innerHTML = '';
    this.textContent = '';
  };
  return element;
}

function createAuthProviderChooserHarness(providers, options) {
  const AuthProviderChooserElement = global.customElements.get('mpr-auth-provider-chooser');
  assert.ok(AuthProviderChooserElement, 'mpr-auth-provider-chooser is defined');
  const element = attachChildTreeApi(attachHostApi(new AuthProviderChooserElement(), new Map()));
  if (providers !== undefined) {
    element.setAttribute('providers', JSON.stringify(providers));
  }
  if (options && options.variant) {
    element.setAttribute('variant', options.variant);
  }
  return { element };
}

function walkStubTree(root) {
  const nodes = [];
  function visit(node) {
    if (!node) {
      return;
    }
    nodes.push(node);
    const children = Array.isArray(node.children) ? node.children : [];
    children.forEach(function visitChild(child) {
      visit(child);
    });
  }
  visit(root);
  return nodes;
}

function findStubNodesByAttribute(root, attributeName, attributeValue) {
  return walkStubTree(root).filter(function matchNode(node) {
    if (!node || typeof node.getAttribute !== 'function') {
      return false;
    }
    const currentValue = node.getAttribute(attributeName);
    return attributeValue === undefined ? currentValue !== null : currentValue === attributeValue;
  });
}

function getStubNodeByAttribute(root, attributeName, attributeValue) {
  const node = findStubNodesByAttribute(root, attributeName, attributeValue)[0];
  assert.ok(
    node,
    'expected node with ' + attributeName + '=' + String(attributeValue),
  );
  return node;
}

function createSettingsElementHarness() {
  const SettingsElement = global.customElements.get('mpr-settings');
  assert.ok(SettingsElement, 'mpr-settings is defined');
  const triggerHost = createStubNode({});
  const button = createStubNode({ supportsEvents: true, attributes: true });
  const label = createStubNode({});
  const panel = createStubNode({ attributes: true });
  const selectorMap = new Map([
    ['[data-mpr-settings="trigger"]', triggerHost],
    ['[data-mpr-settings="toggle"]', button],
    ['[data-mpr-settings="label"]', label],
    ['[data-mpr-settings="panel"]', panel],
  ]);
  const element = attachHostApi(new SettingsElement(), selectorMap);
  element.dataset = element.dataset || {};
  element.__setSlotNodes({
    panel: [createSlotNode('Panel Slot Content')],
  });
  return { element, button, label, panel };
}

function createSitesElementHarness(links) {
  const SitesElement = global.customElements.get('mpr-sites');
  assert.ok(SitesElement, 'mpr-sites is defined');
  const listHost = createStubNode({});
  const anchors = Array.isArray(links)
    ? links.map((_entry, index) =>
        createStubNode({ attributes: true, supportsEvents: true }),
      )
    : [];
  anchors.forEach((anchor, index) => {
    anchor.attributes = anchor.attributes || {};
    anchor.attributes['data-mpr-sites-index'] = String(index);
  });
  const selectorMap = new Map([['[data-mpr-sites="list"]', listHost]]);
  const multiSelectorMap = new Map();
  multiSelectorMap.set('[data-mpr-sites-index]', anchors);
  const element = attachHostApi(new SitesElement(), selectorMap, multiSelectorMap);
  element.dataset = element.dataset || {};
  return { element, anchors };
}

function createLegalDocumentElementHarness() {
  const LegalDocumentElement = global.customElements.get('mpr-legal-document');
  assert.ok(LegalDocumentElement, 'mpr-legal-document is defined');
  const element = attachHostApi(new LegalDocumentElement(), new Map());
  element.dataset = element.dataset || {};
  element.ownerDocument = global.document;
  return { element };
}

function createUserElementHarness(options) {
  const settings = Object.assign({ menuItems: [] }, options);
  const UserElement = global.customElements.get('mpr-user');
  assert.ok(UserElement, 'mpr-user is defined');
  const trigger = createStubNode({ supportsEvents: true, attributes: true });
  const avatarWrapper = createStubNode({ attributes: true });
  const avatarImage = createStubNode({ attributes: true });
  const name = createStubNode({});
  const menu = createStubNode({ attributes: true });
  const logoutButton = createStubNode({ supportsEvents: true, attributes: true });

  const selectorMap = new Map([
    ['[data-mpr-user="trigger"]', trigger],
    ['[data-mpr-user="avatar"]', avatarWrapper],
    ['[data-mpr-user="avatar-image"]', avatarImage],
    ['[data-mpr-user="name"]', name],
    ['[data-mpr-user="menu"]', menu],
    ['[data-mpr-user="logout"]', logoutButton],
  ]);

  const menuItems = Array.isArray(settings.menuItems)
    ? settings.menuItems.map((menuItem, index) => {
        const menuItemNode = createStubNode({
          attributes: true,
          supportsEvents: true,
        });
        menuItemNode.setAttribute('data-mpr-user-index', String(index));
        if (menuItem && menuItem.action) {
          menuItemNode.setAttribute('data-mpr-user-action', menuItem.action);
        }
        return menuItemNode;
      })
    : [];
  const multiSelectorMap = new Map([
    ['[data-mpr-user="menu-item"]', menuItems],
  ]);

  const element = attachHostApi(new UserElement(), selectorMap, multiSelectorMap);
  element.dataset = element.dataset || {};
  return {
    element,
    trigger,
    avatarWrapper,
    avatarImage,
    name,
    menu,
    logoutButton,
    menuItems,
  };
}

test('mpr-header reflects attributes and updates values', () => {
  resetEnvironment();
  loadLibrary();
  const harness = createHeaderElementHarness();
  const headerElement = harness.element;

  headerElement.setAttribute('brand-label', 'Custom Brand');
  headerElement.setAttribute('brand-href', '/home');
  headerElement.setAttribute(
    'nav-links',
    JSON.stringify([{ label: 'Docs', href: '#docs' }]),
  );
  headerElement.setAttribute(
    'horizontal-links',
    JSON.stringify({
      alignment: 'right',
      links: [{ label: 'Pricing', href: '/pricing' }],
    }),
  );
  headerElement.setAttribute('settings-label', 'Preferences');
  headerElement.setAttribute('settings', 'false');
  const authConfig = setGoogleAuthConfig(headerElement, {
    googleClientId: 'example-site',
    tenantId: 'tenant-alpha',
  });
  headerElement.setAttribute(
    'theme-config',
    JSON.stringify({ initialMode: 'light' }),
  );

  headerElement.connectedCallback();

  assert.equal(
    headerElement.getAttribute('brand-label'),
    'Custom Brand',
    'attribute remains accessible for dataset reflection',
  );
  assert.equal(headerElement.dataset.brandLabel, 'Custom Brand');
  assert.equal(harness.brandLink.textContent, 'Custom Brand');
  assert.equal(
    harness.brandLink.getAttribute && harness.brandLink.getAttribute('href'),
    '/home',
    'brand href reflects attribute',
  );
  assert.ok(
    harness.nav.innerHTML.indexOf('Docs') !== -1,
    'nav links rendered from attribute JSON',
  );
  assert.ok(
    harness.horizontalLinks.innerHTML.indexOf('Pricing') !== -1,
    'horizontal links rendered from attribute JSON',
  );
  assert.equal(
    harness.horizontalLinks.getAttribute('data-mpr-align'),
    'right',
    'horizontal links alignment reflected on the row container',
  );
  assert.equal(
    harness.root.classList.contains('mpr-header--no-settings'),
    true,
    'settings toggle disabled when attribute false',
  );
  assert.deepEqual(
    JSON.parse(headerElement.getAttribute('auth-config')),
    authConfig,
    'canonical provider configuration remains on the host',
  );

  headerElement.setAttribute('brand-label', 'Next Brand');
  assert.equal(harness.brandLink.textContent, 'Next Brand');
});

test('MU-134: mpr-header sets rel="noopener noreferrer" when horizontal-links target is _blank', () => {
  resetEnvironment();
  loadLibrary();
  const harness = createHeaderElementHarness();
  const headerElement = harness.element;

  headerElement.setAttribute(
    'horizontal-links',
    JSON.stringify({
      alignment: 'center',
      links: [
        { label: 'Pricing', href: '/pricing' },
        { label: 'Docs', href: 'https://example.com/docs', target: '_blank' },
      ],
    }),
  );

  headerElement.connectedCallback();

  assert.match(
    harness.horizontalLinks.innerHTML,
    /<a href="\/pricing">Pricing<\/a>/,
    'inline link without target/rel omits extra attributes',
  );
  assert.match(
    harness.horizontalLinks.innerHTML,
    /<a href="https:\/\/example\.com\/docs" target="_blank" rel="noopener noreferrer">Docs<\/a>/,
    'inline link with target _blank receives noopener rel by default',
  );
});

test('mpr-header wires the user menu element with logout and tenant attributes', () => {
  resetEnvironment();
  loadLibrary();
  const harness = createHeaderElementHarness();
  const authConfig = setGoogleAuthConfig(harness.element, {
    tenantId: 'tenant-demo',
  });
  harness.element.setAttribute('logout-url', '/signed-out');
  harness.element.setAttribute('sign-out-label', 'Log out');
  harness.element.setAttribute('user-menu-display-mode', 'avatar-name');
  harness.element.setAttribute('user-menu-avatar-url', 'https://cdn.example.com/avatar.png');
  harness.element.setAttribute('user-menu-avatar-label', 'Profile photo');
  harness.element.connectedCallback();

  assert.ok(harness.userMenu, 'user menu host is available');
  assert.deepEqual(
    JSON.parse(harness.userMenu.getAttribute('auth-config')),
    authConfig,
    'canonical auth config is forwarded to the user menu',
  );
  assert.equal(
    harness.userMenu.getAttribute('logout-url'),
    '/signed-out',
    'logout url is forwarded to the user menu',
  );
  assert.equal(
    harness.userMenu.getAttribute('logout-label'),
    'Log out',
    'logout label is forwarded to the user menu',
  );
  assert.equal(
    harness.userMenu.getAttribute('display-mode'),
    'avatar-name',
    'display mode is forwarded to the user menu',
  );
  assert.equal(
    harness.userMenu.getAttribute('avatar-url'),
    'https://cdn.example.com/avatar.png',
    'avatar url is forwarded to the user menu',
  );
  assert.equal(
    harness.userMenu.getAttribute('avatar-label'),
    'Profile photo',
    'avatar label is forwarded to the user menu',
  );
});

test('mpr-header uses a slotted mpr-user element for header menu wiring', () => {
  resetEnvironment();
  loadLibrary();
  const harness = createHeaderElementHarness({ includeInternalUserMenu: false });
  const slottedUserMenu = createStubNode({
    attributes: true,
    classList: true,
    supportsEvents: true,
  });
  slottedUserMenu.tagName = 'MPR-USER';
  slottedUserMenu.setAttribute('display-mode', 'avatar');
  harness.element.__setSlotNodes({ aux: [slottedUserMenu] });
  const authConfig = setGoogleAuthConfig(harness.element, {
    tenantId: 'tenant-demo',
  });
  harness.element.setAttribute('logout-url', '/signed-out');
  harness.element.setAttribute('sign-out-label', 'Log out');
  harness.element.setAttribute('user-menu-display-mode', 'avatar-name');

  harness.element.connectedCallback();

  assert.equal(
    slottedUserMenu.getAttribute('data-mpr-header'),
    'user-menu',
    'slotted user menu is tagged for header styling',
  );
  assert.deepEqual(
    JSON.parse(slottedUserMenu.getAttribute('auth-config')),
    authConfig,
    'canonical auth config is forwarded to the slotted user menu',
  );
  assert.equal(
    slottedUserMenu.getAttribute('logout-url'),
    '/signed-out',
    'logout url is forwarded to the slotted user menu',
  );
  assert.equal(
    slottedUserMenu.getAttribute('logout-label'),
    'Log out',
    'logout label is forwarded to the slotted user menu',
  );
  assert.equal(
    slottedUserMenu.getAttribute('display-mode'),
    'avatar',
    'slotted user menu preserves the explicit display mode',
  );
  assert.equal(
    slottedUserMenu.classList.contains('mpr-header__user'),
    true,
    'slotted user menu inherits header user styling class',
  );
});

test('F008: Apple-enabled header keeps its nested mpr-user on the owning auth controller', async () => {
  resetEnvironment();
  const capture = captureConsoleErrors();
  try {
    loadLibrary();
    let currentUserCallCount = 0;
    global.getCurrentUser = function getCurrentUser() {
      currentUserCallCount += 1;
      return null;
    };
    global.logout = function logout() {
      return Promise.resolve();
    };
    global.setAuthTenantId = function setAuthTenantId() {};

    const headerHarness = createHeaderElementHarness({ includeInternalUserMenu: false });
    const headerElement = headerHarness.element;
    headerElement.tagName = 'MPR-HEADER';
    headerElement.setAttribute('brand-href', '/app');
    const authConfig = createAppleAuthConfig({
      tenantId: 'tenant-alpha',
    });
    headerElement.setAttribute('auth-config', JSON.stringify(authConfig));
    headerElement.setAttribute('logout-url', '/logout');
    headerElement.setAttribute('sign-out-label', 'Log out');
    headerElement.setAttribute('user-menu-display-mode', 'avatar');

    const userHarness = createUserElementHarness();
    const userElement = userHarness.element;
    userElement.tagName = 'MPR-USER';
    userElement.parentElement = headerElement;
    userElement.parentNode = headerElement;
    headerElement.__setSlotNodes({ aux: [userElement] });

    userElement.connectedCallback();

    assert.equal(
      currentUserCallCount,
      0,
      'nested user menu waits for the header auth controller instead of fetching the profile directly',
    );

    assert.equal(
      userElement.getAttribute('data-mpr-user-error'),
      null,
      'nested user menu does not emit a startup configuration error before header wiring runs',
    );
    assert.equal(
      userElement.getAttribute('data-mpr-user-status'),
      'unauthenticated',
      'nested user menu renders in the unauthenticated state from inherited header config',
    );

    headerElement.connectedCallback();
    await flushAsync();

    assert.deepEqual(
      JSON.parse(userElement.getAttribute('auth-config')),
      authConfig,
      'header forwards the resolved auth config onto the slotted user menu',
    );
    const tenantErrors = capture.messages.filter((message) =>
      message.indexOf('mpr-ui.tenant_id_required') !== -1,
    );
    assert.equal(
      tenantErrors.length,
      0,
      'no tenant bootstrap errors are logged while the nested user menu waits for header wiring',
    );
  } finally {
    capture.restore();
  }
});

test('mpr-header enables settings button when settings attribute true', () => {
  resetEnvironment();
  loadLibrary();
  const harness = createHeaderElementHarness();
  const headerElement = harness.element;

  headerElement.setAttribute('settings', 'true');

  headerElement.connectedCallback();

  assert.equal(
    harness.root.classList.contains('mpr-header--no-settings'),
    false,
    'settings attribute enables header settings button',
  );
});

test('mpr-header ignores legacy attributes', async () => {
  const legacyCases = [
    {
      name: 'settings-enabled',
      applyAttributes: function applyAttributes(headerElement) {
        headerElement.setAttribute('settings-enabled', 'true');
      },
      assertOutcome: function assertOutcome(headerHarness) {
        assert.equal(
          headerHarness.root.classList.contains('mpr-header--no-settings'),
          true,
          'settings-enabled should not enable the settings button',
        );
      },
    },
    {
      name: 'flat-auth-attributes',
      setupGlobals: function setupGlobals() {
        global.google = {
          accounts: {
            id: {
              renderButton() {},
              initialize() {},
              prompt() {},
            },
          },
        };
      },
      applyAttributes: function applyAttributes(headerElement) {
        headerElement.setAttribute('google-site-id', 'legacy-site');
        headerElement.setAttribute('tauth-tenant-id', 'legacy-tenant');
      },
      assertOutcome: function assertOutcome(headerHarness, headerElement) {
        const controller = headerElement.__headerController;
        const authController =
          controller && typeof controller.getAuthController === 'function'
            ? controller.getAuthController()
            : null;
        assert.equal(
          authController,
          null,
          'flat auth attributes should be ignored',
        );
        assert.equal(
          headerHarness.root.classList.contains('mpr-header--no-auth'),
          true,
          'flat auth attributes should not enable auth UI',
        );
      },
    },
  ];

  for (const legacyCase of legacyCases) {
    resetEnvironment();
    if (legacyCase.setupGlobals) {
      legacyCase.setupGlobals();
    }
    loadLibrary();
    const headerHarness = createHeaderElementHarness();
    const headerElement = headerHarness.element;
    legacyCase.applyAttributes(headerElement);
    headerElement.connectedCallback();
    await flushAsync();
    legacyCase.assertOutcome(headerHarness, headerElement);
  }
});

test('mpr-header logs legacy attributes', async () => {
  const legacyAttributeErrorCode = 'mpr-ui.dsl.legacy_attribute';
  const legacyCases = [
    {
      name: 'settings-enabled',
      expectedToken: 'settings-enabled',
      applyAttributes: function applyAttributes(headerElement) {
        headerElement.setAttribute('settings-enabled', 'true');
      },
    },
    {
      name: 'theme-mode',
      expectedToken: 'theme-mode',
      applyAttributes: function applyAttributes(headerElement) {
        headerElement.setAttribute('theme-mode', 'dark');
      },
    },
  ];

  for (const legacyCase of legacyCases) {
    resetEnvironment();
    if (legacyCase.setupGlobals) {
      legacyCase.setupGlobals();
    }
    const capture = captureConsoleErrors();
    try {
      loadLibrary();
      const headerHarness = createHeaderElementHarness();
      const headerElement = headerHarness.element;
      legacyCase.applyAttributes(headerElement);
      headerElement.connectedCallback();
      await flushAsync();
      const matched = capture.messages.some(
        (message) =>
          message.indexOf(legacyAttributeErrorCode) !== -1 &&
          message.indexOf(legacyCase.expectedToken) !== -1,
      );
      assert.ok(
        matched,
        'expected legacy DSL log for ' + legacyCase.name,
      );
    } finally {
      capture.restore();
    }
  }
});

test('mpr-header projects slot content into brand, nav, and actions', () => {
  resetEnvironment();
  loadLibrary();
  const harness = createHeaderElementHarness();
  const headerElement = harness.element;

  const brandSlot = createSlotNode('Logo Slot');
  const navLeftSlot = createSlotNode('Nav Left Slot');
  const navRightSlot = createSlotNode('Nav Right Slot');
  const auxSlot = createSlotNode('Aux Slot');
  headerElement.__setSlotNodes({
    brand: [brandSlot],
    'nav-left': [navLeftSlot],
    'nav-right': [navRightSlot],
    aux: [auxSlot],
  });

  headerElement.connectedCallback();

  assert.ok(
    harness.brandContainer.children.indexOf(brandSlot) !== -1,
    'brand slot appended to brand container',
  );
  assert.ok(
    harness.nav.children.indexOf(navLeftSlot) !== -1 ||
      harness.nav.children.indexOf(navRightSlot) !== -1,
    'nav slot nodes appended to nav container',
  );
  assert.ok(
    harness.actions.children.indexOf(auxSlot) !== -1,
    'aux slot appended to actions container',
  );
});

test('mpr-header auth-config configures provider endpoints', async () => {
  resetEnvironment();
  const googleStub = {
    accounts: {
      id: {
        renderButton() {},
        initialize() {},
        prompt() {},
      },
    },
  };
  global.google = googleStub;
  loadLibrary();
  const harness = createHeaderElementHarness();
  const headerElement = harness.element;
  setGoogleAuthConfig(headerElement, {
    googleClientId: 'docker-demo-site',
    tenantId: 'tenant-demo',
    sessionPath: '/auth/custom-session',
  });

  headerElement.connectedCallback();
  await flushAsync();

  const controller = headerElement.__headerController;
  assert.ok(controller, 'header controller initialized');
  const authController =
    controller && typeof controller.getAuthController === 'function'
      ? controller.getAuthController()
      : null;
  assert.ok(authController, 'auth controller attached to header');
  const authOptions = authController && authController.state && authController.state.options;
  assert.ok(authOptions, 'auth options available on controller state');
  assert.equal(
    authOptions.tauthUrl,
    'http://localhost:8080',
    'TAuth origin flows into auth options',
  );
  assert.equal(authOptions.providers.google.loginPath, '/auth/google');
  assert.equal(authOptions.logoutPath, '/auth/logout');
  assert.equal(authOptions.providers.google.noncePath, '/auth/nonce');
  assert.equal(authOptions.sessionPath, '/auth/custom-session');
  assert.equal(authOptions.tenantId, 'tenant-demo');
});

test('B059: mpr-header renders a nonce-bound Google Identity button', async () => {
  resetEnvironment();
  const callOrder = [];
  let initializeCallCount = 0;
  global.google = {
    accounts: {
      id: {
        initialize() {
          initializeCallCount += 1;
          callOrder.push('initialize');
        },
        renderButton() {
          callOrder.push('renderButton');
        },
        prompt() {},
      },
    },
  };

  loadLibrary();
  const harness = createHeaderElementHarness();
  const headerElement = harness.element;
  setGoogleAuthConfig(headerElement, {
    googleClientId: 'header-race-site',
    googleLoginPath: '/auth/login',
    tenantId: 'tenant-race',
  });

  headerElement.connectedCallback();
  await flushAsync();
  await flushAsync();

  assert.equal(
    initializeCallCount,
    1,
    'header initializes Google Identity with the prepared nonce',
  );
  assert.deepEqual(
    callOrder,
    ['initialize', 'renderButton'],
    'header initializes Google Identity before it renders the provider button',
  );
  const headerSignInButton = getStubNodeByAttribute(
    harness.authActionsHost,
    'data-mpr-auth-action',
    'google',
  );
  assert.equal(headerSignInButton.tagName, 'DIV', 'header gives GIS a dedicated render host');
  assert.equal(
    headerSignInButton.getAttribute('data-test'),
    'auth-provider-google',
    'header exposes a visible first-party sign-in control',
  );
  assert.equal(
    getStubNodeByAttribute(
      harness.authActionsHost,
      'data-mpr-auth-actions',
      'root',
    ).getAttribute('data-mpr-auth-action-status'),
    'ready',
    'header provider actions are ready after GIS renders the button',
  );
});

test('Google nonce issuance uses three increasing delays for HTTP 503', async (testContext) => {
  const scenarios = [
    { name: 'HTTP recovery', statuses: [503, 503, 503, 200], durations: [312, 625, 1250] },
    { name: 'request hook recovery', hook: true, statuses: [503, 503, 503, 200], durations: [312, 625, 1250] },
    { name: 'HTTP exhaustion', statuses: [503, 503, 503, 503], durations: [312, 625, 1250] },
    { name: 'authorization rejection', statuses: [401], durations: [] },
    { name: 'capacity rejection', statuses: [429], durations: [] },
    { name: 'generic server error', statuses: [500], durations: [] },
    { name: 'standalone client terminal error', hook: true, statuses: [null], durations: [] },
  ];
  for (const scenario of scenarios) {
    await testContext.test(scenario.name, async (subtest) => {
      resetEnvironment();
      const delays = [];
      const originalSetTimeout = global.setTimeout;
      subtest.mock.method(Math, 'random', () => 0.5);
      subtest.mock.method(global, 'setTimeout', (callback, delay) => {
        delays.push(delay);
        return originalSetTimeout(callback, 0);
      });
      global.google = { accounts: { id: { initialize() {}, renderButton() {} } } };
      let attemptCount = 0;
      const requestNonce = async () => {
        assert.ok(attemptCount < scenario.statuses.length, 'nonce retry limit exceeded');
        const status = scenario.statuses[attemptCount++];
        if (!scenario.hook) {
          return {
            ok: status === 200,
            status,
            json: async () => ({ nonce: 'retry-test-nonce' }),
          };
        }
        if (status === 200) {
          return 'retry-test-nonce';
        }
        if (status === null) {
          throw new Error('tauth.nonce_failed');
        }
        throw Object.assign(new Error('nonce request failed'), { status });
      };
      if (scenario.hook) {
        global.requestNonce = requestNonce;
      } else {
        global.fetch = requestNonce;
      }
      const host = createStubNode({ supportsEvents: true, attributes: true });
      const controller = loadLibrary().createAuthHeader(host, createGoogleAuthConfig());
      subtest.after(() => controller.destroy());
      if (scenario.statuses.at(-1) === 200) {
        assert.deepEqual(await Promise.all([
          controller.prepareGoogleNonce(),
          controller.prepareGoogleNonce(),
        ]), ['retry-test-nonce', 'retry-test-nonce']);
      } else {
        await assert.rejects(controller.prepareGoogleNonce(), /nonce issuance failed|tauth\.nonce_failed/);
      }
      assert.equal(attemptCount, scenario.statuses.length);
      assert.deepEqual(delays, scenario.durations);
    });
  }
});

for (const lifecycleChange of ['reconfiguration', 'destruction']) {
  test(`Google nonce retries cancel on ${lifecycleChange}`, async (testContext) => {
    resetEnvironment();
    global.google = { accounts: { id: { initialize() {}, renderButton() {} } } };
    const originalSetTimeout = global.setTimeout;
    let scheduledRetry;
    const retryTimer = Symbol('nonce retry timer');
    testContext.mock.method(global, 'setTimeout', (callback, delay) => {
      if (delay > 0) {
        scheduledRetry = callback;
        return retryTimer;
      }
      return originalSetTimeout(callback, delay);
    });
    const clearTimeout = testContext.mock.method(global, 'clearTimeout', (timer) => {
      assert.equal(timer, retryTimer);
      scheduledRetry = null;
    });
    const requests = [];
    let resolveReplacement;
    global.fetch = async (url) => {
      requests.push(new URL(url).pathname);
      if (requests.length === 1) {
        return { ok: false, status: 503, json: async () => ({}) };
      }
      return new Promise((resolve) => { resolveReplacement = resolve; });
    };
    const host = createStubNode({ supportsEvents: true, attributes: true });
    const controller = loadLibrary().createAuthHeader(host, createGoogleAuthConfig());
    testContext.after(() => controller.destroy());
    const canceledRequest = controller.prepareGoogleNonce().catch((error) => error);
    await flushAsync();
    assert.equal(typeof scheduledRetry, 'function');
    let replacementRequest;
    if (lifecycleChange === 'reconfiguration') {
      controller.updateOptions(createGoogleAuthConfig({ googleNoncePath: '/auth/replacement-nonce' }));
      replacementRequest = controller.prepareGoogleNonce();
    } else {
      controller.destroy();
    }
    assert.match((await canceledRequest).message, /stale_google_identity/);
    assert.equal(clearTimeout.mock.callCount(), 1);
    assert.equal(scheduledRetry, null);
    if (replacementRequest) {
      const concurrentRequest = controller.prepareGoogleNonce();
      resolveReplacement({ ok: true, json: async () => ({ nonce: 'replacement-nonce' }) });
      assert.deepEqual(await Promise.all([replacementRequest, concurrentRequest]), ['replacement-nonce', 'replacement-nonce']);
      assert.deepEqual(requests, ['/auth/nonce', '/auth/replacement-nonce']);
    } else {
      assert.deepEqual(requests, ['/auth/nonce']);
    }
  });
}

test('Google nonce request hook receives lifecycle cancellation', async () => {
  resetEnvironment();
  let receivedSignal;
  global.requestNonce = (signal) => {
    receivedSignal = signal;
    return new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    });
  };
  const host = createStubNode({ supportsEvents: true, attributes: true });
  const controller = loadLibrary().createAuthHeader(host, createGoogleAuthConfig());
  const canceledRequest = controller.prepareGoogleNonce().catch((error) => error);
  await flushAsync();
  controller.destroy();
  assert.equal(receivedSignal?.aborted, true);
  assert.match((await canceledRequest).message, /stale_google_identity/);
});

test('B059: mpr-header cancels Google button work when it disconnects', async () => {
  resetEnvironment();
  const callOrder = [];
  let nonceRequestCalls = 0;
  global.google = {
    accounts: {
      id: {
        initialize() {
          callOrder.push('initialize');
        },
        renderButton() {
          callOrder.push('renderButton');
        },
        prompt() {},
      },
    },
  };
  global.requestNonce = function requestNonce() {
    nonceRequestCalls += 1;
    return Promise.reject(new Error('unexpected background nonce request'));
  };

  try {
    loadLibrary();
    const harness = createHeaderElementHarness();
    const headerElement = harness.element;
    setGoogleAuthConfig(headerElement, {
      googleClientId: 'header-race-site',
      googleLoginPath: '/auth/login',
      tenantId: 'tenant-race',
    });

    headerElement.connectedCallback();
    headerElement.disconnectedCallback();
    await flushAsync();
    await flushAsync();

    const headerErrorEvents = headerElement.__dispatchedEvents.filter(
      function filterHeaderError(entry) {
        return entry.type === 'mpr-ui:header:error';
      },
    );
    assert.deepEqual(callOrder, [], 'disconnected header does not initialize or render GIS');
    assert.equal(nonceRequestCalls, 0, 'disconnected header does not request a nonce');
    assert.equal(headerErrorEvents.length, 0, 'disconnect emits no hidden header errors');
  } finally {
    delete global.requestNonce;
  }
});

test('mpr-header rebinds auth endpoints when tauth-url changes after first render', async () => {
  resetEnvironment();
  const initAuthCalls = [];
  const fetchCalls = [];
  const exchangePayloads = [];
  const initializeCalls = [];
  let buttonOptions;
  global.location = { origin: 'http://fallback-origin.test' };
  global.google = {
    accounts: {
      id: {
        renderButton(_target, options) { buttonOptions = options; },
        initialize(config) {
          initializeCalls.push(config);
        },
        prompt() {},
      },
    },
  };
  global.initAuthClient = function initAuthClient(config) {
    initAuthCalls.push(config);
    return Promise.resolve();
  };
  global.getCurrentUser = function getCurrentUser() {
    return Promise.resolve(null);
  };
  global.fetch = function fetch(url, init) {
    fetchCalls.push(String(url));
    const pathname = new URL(String(url), 'http://fallback-origin.test').pathname;
    if (pathname === '/auth/google') {
      exchangePayloads.push(JSON.parse(init.body));
      return Promise.resolve({
        ok: true,
        json: function json() {
          return Promise.resolve({ user_email: 'updated@example.com' });
        },
      });
    }
    return Promise.resolve({
      ok: true,
      json: function json() {
        return Promise.resolve({ nonce: 'updated-nonce-token' });
      },
    });
  };

  loadLibrary();
  const harness = createHeaderElementHarness();
  const headerElement = harness.element;
  setGoogleAuthConfig(headerElement, {
    googleClientId: 'docker-demo-site',
    tauthUrl: '',
    tenantId: 'tenant-demo',
  });

  headerElement.connectedCallback();
  await flushAsync();
  await flushAsync();

  setGoogleAuthConfig(headerElement, {
    googleClientId: 'docker-demo-site',
    tauthUrl: 'http://localhost:8080',
    tenantId: 'tenant-demo',
  });
  await flushAsync();
  await flushAsync();

  const controller = headerElement.__headerController;
  assert.ok(controller, 'header controller initialized');
  const authController =
    controller && typeof controller.getAuthController === 'function'
      ? controller.getAuthController()
      : null;
  assert.ok(authController, 'auth controller attached to header');
  const authOptions = authController && authController.state && authController.state.options;
  assert.ok(authOptions, 'auth options available on controller state');
  assert.equal(
    authOptions.tauthUrl,
    'http://localhost:8080',
    'updated TAuth origin replaces the initial same-origin base URL',
  );
  assert.equal(
    initAuthCalls[initAuthCalls.length - 1] && initAuthCalls[initAuthCalls.length - 1].baseUrl,
    'http://localhost:8080',
    'initAuthClient reboots with the updated base URL',
  );
  assert.equal(initializeCalls.length, 1, 'unchanged Google config reuses its initialization');
  assert.equal(
    initializeCalls[0].nonce,
    'updated-nonce-token',
    'updated button initializes GIS with the issued nonce',
  );
  buttonOptions.click_listener();
  await initializeCalls[0].callback({ credential: 'updated-header-token', state: buttonOptions.state });
  assert.deepEqual(
    fetchCalls,
    [
      '/auth/nonce',
      'http://localhost:8080/auth/nonce',
      'http://localhost:8080/auth/google',
    ],
    'credential exchange requests switch to the updated TAuth origin after auth-config changes',
  );
  assert.deepEqual(
    exchangePayloads,
    [{ google_id_token: 'updated-header-token', nonce_token: 'updated-nonce-token' }],
    'updated nonce is paired with the credential exchange',
  );
});

test('mpr-header keeps receiving auth callbacks after tauth-url rebinding when TAuth retains the original callbacks', async () => {
  resetEnvironment();
  const authenticatedProfile = {
    display: 'Ada Lovelace',
    given_name: 'Ada',
    avatar_url: 'https://cdn.example.com/ada.png',
    user_email: 'ada@example.com',
  };
  let retainedCallbacks = null;
  global.location = { origin: 'http://fallback-origin.test' };
  global.google = {
    accounts: {
      id: {
        renderButton() {},
        initialize() {},
        prompt() {},
      },
    },
  };
  global.initAuthClient = function initAuthClient(config) {
    if (!retainedCallbacks) {
      retainedCallbacks = config;
    }
    return Promise.resolve();
  };
  global.getCurrentUser = function getCurrentUser() {
    return Promise.resolve(null);
  };
  global.fetch = function fetch() {
    return Promise.resolve({
      ok: true,
      json: function json() {
        return Promise.resolve({ nonce: 'updated-nonce-token' });
      },
    });
  };

  loadLibrary();
  const harness = createHeaderElementHarness();
  const headerElement = harness.element;
  setGoogleAuthConfig(headerElement, {
    googleClientId: 'docker-demo-site',
    tauthUrl: '',
    tenantId: 'tenant-demo',
  });

  headerElement.connectedCallback();
  await flushAsync();
  await flushAsync();

  assert.ok(retainedCallbacks, 'initial auth callbacks registered with initAuthClient');

  setGoogleAuthConfig(headerElement, {
    googleClientId: 'docker-demo-site',
    tauthUrl: 'http://localhost:8080',
    tenantId: 'tenant-demo',
  });
  await flushAsync();
  await flushAsync();

  retainedCallbacks.onAuthenticated(authenticatedProfile);
  await flushAsync();

  const controller = headerElement.__headerController;
  assert.ok(controller, 'header controller initialized');
  const authController =
    controller && typeof controller.getAuthController === 'function'
      ? controller.getAuthController()
      : null;
  assert.ok(authController, 'auth controller attached to header');
  assert.deepEqual(
    authController.state.profile,
    authenticatedProfile,
    'existing TAuth callbacks still authenticate the header after auth-config rebinding',
  );
  assert.equal(
    harness.root.classList.contains('mpr-header--authenticated'),
    true,
    'header view refreshes when the retained TAuth callback reports authentication',
  );
  const authenticatedEvents = headerElement.__dispatchedEvents.filter(
    (eventEntry) => eventEntry.type === 'mpr-ui:auth:authenticated',
  );
  assert.equal(
    authenticatedEvents.length,
    1,
    'header emits an authenticated event when the retained callback reports authentication',
  );
});

test('createAuthHeader ignores an in-flight credential exchange after tauth-url change', async () => {
  resetEnvironment();
  const library = loadLibrary();
  const authenticatedProfile = {
    display: 'Dorothy Vaughan',
    given_name: 'Dorothy',
    avatar_url: 'https://cdn.example.com/dorothy.png',
    user_email: 'dorothy@example.com',
  };
  const exchangeTenantCalls = [];
  let currentTenantId = null;
  let resolveExchangeProfile;
  global.location = { origin: 'http://fallback-origin.test' };
  global.google = {
    accounts: {
      id: {
        renderButton() {},
        initialize() {},
        prompt() {},
      },
    },
  };
  global.initAuthClient = function initAuthClient() {
    return Promise.resolve();
  };
  global.getCurrentUser = function getCurrentUser() {
    return Promise.resolve(null);
  };
  global.setAuthTenantId = function setAuthTenantId(tenantId) {
    currentTenantId = tenantId;
  };
  global.exchangeGoogleCredential = function exchangeGoogleCredential() {
    exchangeTenantCalls.push(currentTenantId);
    return new Promise(function waitForExchange(resolve) {
      resolveExchangeProfile = resolve;
    });
  };

  const hostElement = attachHostApi(new global.HTMLElement(), new Map());
  const authController = library.createAuthHeader(hostElement, createGoogleAuthConfig({
    googleClientId: 'credential-race-client',
    tauthUrl: 'http://localhost:8080',
    googleLoginPath: '/auth/login',
    tenantId: 'tenant-alpha',
  }));

  await flushAsync();
  await flushAsync();

  const exchangePromise = authController.handleCredential({
    credential: 'signed-id-token',
  }, 'race-nonce');
  await flushAsync();

  assert.deepEqual(
    exchangeTenantCalls,
    ['tenant-alpha'],
    'credential exchange starts against the original tenant configuration',
  );

  authController.updateOptions(
    Object.assign({}, authController.state.options, {
      tauthUrl: 'http://localhost:9090',
    }),
  );
  await flushAsync();
  await flushAsync();

  resolveExchangeProfile(authenticatedProfile);
  await exchangePromise;
  await flushAsync();

  assert.equal(
    authController.state.options.tauthUrl,
    'http://localhost:9090',
    'controller options switch to the updated tauth-url',
  );
  assert.equal(
    authController.state.profile,
    null,
    'stale credential exchanges do not authenticate the controller after auth options change',
  );
  assert.equal(
    authController.state.status,
    'unauthenticated',
    'controller stays unauthenticated after discarding the stale exchange result',
  );
  const authenticatedEvents = hostElement.__dispatchedEvents.filter(
    (eventEntry) => eventEntry.type === 'mpr-ui:auth:authenticated',
  );
  assert.equal(
    authenticatedEvents.length,
    0,
    'stale credential exchange results do not emit authenticated events',
  );
});

test('B062: public auth controller omits programmatic Google One Tap methods', () => {
  resetEnvironment();
  const library = loadLibrary();
  const hostElement = attachHostApi(new global.HTMLElement(), new Map());
  const authController = library.createAuthHeader(
    hostElement,
    createGoogleAuthConfig(),
  );

  assert.equal(authController.startGoogleSignIn, undefined);
  assert.equal(authController.startProvider, undefined);
  assert.equal(typeof authController.startAppleSignIn, 'function');
  assert.equal(typeof authController.prepareGoogleNonce, 'function');
  assert.equal(typeof authController.handleCredential, 'function');
  authController.destroy();
});

test('createAuthHeader prepares GIS with a nonce only when a Google button requests it', async () => {
  resetEnvironment();
  delete global.initAuthClient;
  delete global.getCurrentUser;
  delete global.requestNonce;
  delete global.exchangeGoogleCredential;
  const library = loadLibrary();
  const authenticatedProfile = {
    display: 'Katherine Johnson',
    given_name: 'Katherine',
    avatar_url: 'https://cdn.example.com/katherine.png',
    user_email: 'katherine@example.com',
  };
  const initializeCalls = [];
  const exchangePayloads = [];
  const requestedPaths = [];
  let nonceCounter = 0;

  function createResponse(status, payload) {
    return {
      ok: status >= 200 && status < 300,
      status,
      json: function json() {
        return Promise.resolve(payload || {});
      },
    };
  }

  global.location = { origin: 'http://fallback-origin.test' };
  installStorageStub();
  global.google = {
    accounts: {
      id: {
        initialize(config) {
          initializeCalls.push(config);
        },
        renderButton() {},
        prompt() {},
      },
    },
  };
  global.fetch = function fetch(url, init) {
    const pathname = new URL(String(url), 'http://fallback-origin.test').pathname;
    requestedPaths.push(pathname);
    if (pathname === '/auth/nonce') {
      nonceCounter += 1;
      return Promise.resolve(
        createResponse(200, { nonce: 'nonce-token-' + String(nonceCounter) }),
      );
    }
    if (pathname === '/auth/google') {
      exchangePayloads.push(JSON.parse(init.body));
      return Promise.resolve(createResponse(200, authenticatedProfile));
    }
    return Promise.reject(new Error('unexpected fetch URL: ' + String(url)));
  };

  const hostElement = attachHostApi(new global.HTMLElement(), new Map());
  const authController = library.createAuthHeader(hostElement, createGoogleAuthConfig({
    googleClientId: 'nonce-stability-client',
    tauthUrl: 'http://localhost:8080',
    tenantId: 'tenant-alpha',
  }));

  await flushAsync();
  await flushAsync();

  assert.equal(initializeCalls.length, 0, 'GIS does not initialize during bootstrap');
  assert.deepEqual(requestedPaths, [], 'bootstrap does not issue background nonce requests');

  await authController.prepareGoogleNonce();
  await flushAsync();

  assert.equal(initializeCalls.length, 1, 'button nonce preparation initializes GIS once');
  assert.equal(initializeCalls[0].client_id, 'nonce-stability-client');
  assert.equal(
    initializeCalls[0].nonce,
    'nonce-token-1',
    'GIS initialization receives the TAuth nonce for the sign-in attempt',
  );

  await initializeCalls[0].callback({
    credential: 'signed-google-id-token',
  });

  assert.deepEqual(
    requestedPaths,
    ['/auth/nonce', '/auth/google'],
    'button preparation requests one TAuth nonce before credential exchange',
  );
  assert.deepEqual(
    exchangePayloads,
    [
      {
        google_id_token: 'signed-google-id-token',
        nonce_token: 'nonce-token-1',
      },
    ],
    'credential exchange pairs the Google token with a freshly issued TAuth nonce',
  );
  assert.equal(nonceCounter, 1, 'credential exchange requests exactly one nonce');
  assert.equal(initializeCalls.length, 1, 'credential exchange does not reinitialize GIS');
  assert.deepEqual(authController.state.profile, authenticatedProfile);
});

test('createAuthHeader stays idle until a Google button requests a nonce', async () => {
  resetEnvironment();
  delete global.initAuthClient;
  delete global.getCurrentUser;
  delete global.requestNonce;
  delete global.exchangeGoogleCredential;
  const library = loadLibrary();
  const authenticatedProfile = { user_email: 'ada@example.com' };
  const initializeCalls = [];
  const exchangePayloads = [];
  const requestedPaths = [];
  const scheduledTimers = new Map();
  let currentTimeMilliseconds = 1_000_000;
  let nonceCounter = 0;
  let nextTimerId = 1;
  const originalDateNow = Date.now;
  const originalSetTimeout = global.setTimeout;
  const originalClearTimeout = global.clearTimeout;

  Date.now = function now() {
    return currentTimeMilliseconds;
  };
  global.setTimeout = function setTimeoutStub(callback, delayMilliseconds) {
    const durationMilliseconds = Number(delayMilliseconds) || 0;
    if (durationMilliseconds > 1_000) {
      const timerId = { id: nextTimerId };
      nextTimerId += 1;
      scheduledTimers.set(timerId, {
        callback,
        durationMilliseconds,
      });
      return timerId;
    }
    return originalSetTimeout(callback, durationMilliseconds);
  };
  global.clearTimeout = function clearTimeoutStub(timerId) {
    if (scheduledTimers.delete(timerId)) {
      return;
    }
    originalClearTimeout(timerId);
  };

  function createResponse(status, payload) {
    return {
      ok: status >= 200 && status < 300,
      status,
      json: function json() {
        return Promise.resolve(payload || {});
      },
    };
  }

  try {
    global.window = createWindowEventTargetStub();
    global.location = { origin: 'http://fallback-origin.test' };
    installStorageStub();
    global.google = {
      accounts: {
        id: {
          initialize(config) {
            initializeCalls.push(config);
          },
          renderButton() {},
          prompt() {},
        },
      },
    };
    global.fetch = function fetch(url, init) {
      const pathname = new URL(String(url), 'http://fallback-origin.test').pathname;
      requestedPaths.push(pathname);
      if (pathname === '/auth/nonce') {
        nonceCounter += 1;
        return Promise.resolve(
          createResponse(200, { nonce: 'nonce-token-' + String(nonceCounter) }),
        );
      }
      if (pathname === '/auth/google') {
        exchangePayloads.push(JSON.parse(init.body));
        return Promise.resolve(createResponse(200, authenticatedProfile));
      }
      return Promise.reject(new Error('unexpected fetch URL: ' + String(url)));
    };

    const hostElement = attachHostApi(new global.HTMLElement(), new Map());
    const authController = library.createAuthHeader(hostElement, createGoogleAuthConfig({
      googleClientId: 'long-lived-tab-client',
      tauthUrl: 'http://localhost:8080',
      tenantId: 'tenant-alpha',
    }));

    await flushAsync();
    await flushAsync();

    assert.equal(initializeCalls.length, 0, 'GIS does not initialize at page load');
    assert.equal(scheduledTimers.size, 0, 'page load does not schedule nonce refresh timers');
    assert.deepEqual(requestedPaths, [], 'page load does not request nonce or session endpoints');

    currentTimeMilliseconds += 4 * 60 * 60 * 1000;
    global.window.dispatchEvent({ type: 'focus' });
    global.document.hidden = false;
    global.document.dispatchEvent({ type: 'visibilitychange' });
    await flushAsync();
    await flushAsync();

    assert.equal(initializeCalls.length, 0, 'idle focus does not initialize GIS');
    assert.equal(scheduledTimers.size, 0, 'idle focus does not schedule nonce refresh timers');
    assert.deepEqual(requestedPaths, [], 'idle focus does not issue background nonce requests');

    await authController.prepareGoogleNonce();
    await flushAsync();
    assert.equal(initializeCalls.length, 1, 'post-idle button preparation initializes GIS once');
    assert.equal(initializeCalls[0].nonce, 'nonce-token-1');

    await initializeCalls[0].callback({ credential: 'post-idle-google-token' });

    assert.deepEqual(
      requestedPaths,
      ['/auth/nonce', '/auth/google'],
      'post-idle button preparation requests one nonce',
    );
    assert.deepEqual(
      exchangePayloads,
      [{ google_id_token: 'post-idle-google-token', nonce_token: 'nonce-token-1' }],
    );
    assert.equal(initializeCalls.length, 1, 'post-idle credential return does not reinitialize GIS');
    assert.deepEqual(authController.state.profile, authenticatedProfile);
  } finally {
    Date.now = originalDateNow;
    global.setTimeout = originalSetTimeout;
    global.clearTimeout = originalClearTimeout;
  }
});

test('createAuthHeader rejects credential callbacks without an attempt nonce', async () => {
  resetEnvironment();
  delete global.initAuthClient;
  delete global.getCurrentUser;
  delete global.requestNonce;
  delete global.exchangeGoogleCredential;
  const library = loadLibrary();
  const initializeCalls = [];
  const requestedPaths = [];

  global.location = { origin: 'http://fallback-origin.test' };
  installStorageStub();
  global.google = {
    accounts: {
      id: {
        initialize(config) {
          initializeCalls.push(config);
        },
        renderButton() {},
        prompt() {},
      },
    },
  };
  global.fetch = function fetch(url) {
    const pathname = new URL(String(url), 'http://fallback-origin.test').pathname;
    requestedPaths.push(pathname);
    return Promise.reject(new Error('unexpected fetch URL: ' + String(url)));
  };

  const hostElement = attachHostApi(new global.HTMLElement(), new Map());
  const authController = library.createAuthHeader(hostElement, createGoogleAuthConfig({
    googleClientId: 'expired-nonce-client',
    tauthUrl: 'http://localhost:8080',
    tenantId: 'tenant-alpha',
  }));

  await flushAsync();
  await flushAsync();

  await authController.handleCredential({ credential: 'legacy-google-id-token' });
  await flushAsync();

  const errorEvents = hostElement.__dispatchedEvents.filter(
    (eventEntry) => eventEntry.type === 'mpr-ui:auth:error',
  );
  assert.equal(initializeCalls.length, 0, 'missing nonce handling does not initialize GIS');
  assert.deepEqual(requestedPaths, [], 'missing nonce handling does not call exchange endpoints');
  assert.equal(errorEvents.length, 1, 'missing nonce handling emits a visible auth error event');
  assert.equal(errorEvents[0].detail.code, 'mpr-ui.auth.missing_nonce');
  assert.equal(authController.state.status, 'unauthenticated');
});

test('createAuthHeader skips fallback profile probes for fresh anonymous config-first bootstrap', async () => {
  resetEnvironment();
  delete global.initAuthClient;
  delete global.getCurrentUser;
  delete global.requestNonce;
  delete global.exchangeGoogleCredential;
  const library = loadLibrary();
  const requestedPaths = [];

  global.location = { origin: 'http://fallback-origin.test' };
  installStorageStub();
  global.google = {
    accounts: {
      id: {
        initialize() {},
        renderButton() {},
        prompt() {},
      },
    },
  };
  global.fetch = function fetch(url) {
    const pathname = new URL(String(url), 'http://fallback-origin.test').pathname;
    requestedPaths.push(pathname);
    return Promise.reject(new Error('unexpected fetch URL: ' + String(url)));
  };

  const hostElement = attachHostApi(new global.HTMLElement(), new Map());
  const authController = library.createAuthHeader(hostElement, createGoogleAuthConfig({
    googleClientId: 'anonymous-bootstrap-client',
    tauthUrl: 'http://localhost:8080',
    tenantId: 'tenant-alpha',
  }));

  await flushAsync();
  await flushAsync();
  await flushAsync();

  assert.equal(authController.state.status, 'unauthenticated');
  assert.deepEqual(requestedPaths, [], 'fresh anonymous bootstrap performs no auth probes');
});

test('createAuthHeader restores the fallback profile from the TAuth session endpoint', async () => {
  resetEnvironment();
  delete global.initAuthClient;
  delete global.getCurrentUser;
  delete global.requestNonce;
  delete global.exchangeGoogleCredential;
  const library = loadLibrary();
  const requestedPaths = [];
  const restoreHintKey = 'tauth.restore.v1:http%3A%2F%2Flocalhost%3A8080:tenant-alpha';
  const profile = {
    user_id: 'U6fYpCTyBv0qcDKw9d0o2g',
    display: 'Grace Hopper',
    given_name: 'Grace',
    avatar_url: 'https://cdn.example.com/grace.png',
    user_email: 'grace@example.com',
  };

  function createResponse(status, payload) {
    return {
      ok: status >= 200 && status < 300,
      status,
      json: function json() {
        return Promise.resolve(payload || {});
      },
    };
  }

  global.location = { origin: 'http://fallback-origin.test' };
  installStorageStub({ [restoreHintKey]: '1' });
  global.google = {
    accounts: {
      id: {
        initialize() {},
        renderButton() {},
        prompt() {},
      },
    },
  };
  global.fetch = function fetch(url) {
    const pathname = new URL(String(url), 'http://fallback-origin.test').pathname;
    requestedPaths.push(pathname);
    if (pathname === '/auth/session') {
      return Promise.resolve(createResponse(200, profile));
    }
    return Promise.reject(new Error('unexpected fetch URL: ' + String(url)));
  };

  const hostElement = attachHostApi(new global.HTMLElement(), new Map());
  const authController = library.createAuthHeader(hostElement, createGoogleAuthConfig({
    googleClientId: 'hinted-bootstrap-client',
    tauthUrl: 'http://localhost:8080',
    tenantId: 'tenant-alpha',
  }));

  await flushAsync();
  await flushAsync();
  await flushAsync();

  assert.equal(requestedPaths.includes('/auth/session'), true, 'restore hint probes /auth/session');
  assert.equal(requestedPaths.includes('/me'), false, 'restore hint does not probe /me');
  assert.equal(
    requestedPaths.includes('/auth/refresh'),
    false,
    'successful profile restore does not call the refresh endpoint',
  );
  assert.deepEqual(authController.state.profile, profile);
  assert.equal(authController.state.status, 'authenticated');
  assert.equal(
    hostElement.getAttribute('data-user-id'),
    profile.user_id,
    'opaque account IDs are reflected without provider-prefix parsing',
  );
  const authenticatedEvents = hostElement.__dispatchedEvents.filter(
    (eventEntry) => eventEntry.type === 'mpr-ui:auth:authenticated',
  );
  assert.equal(
    authenticatedEvents.length,
    1,
    'restored opaque account profile emits one authenticated event',
  );
  assert.deepEqual(
    authenticatedEvents[0].detail,
    { profile },
    'authenticated event preserves the opaque account profile payload',
  );
});

test('createAuthHeader clears a stale TAuth restore hint from an anonymous session status', async () => {
  resetEnvironment();
  delete global.initAuthClient;
  delete global.getCurrentUser;
  delete global.requestNonce;
  delete global.exchangeGoogleCredential;
  const library = loadLibrary();
  const requestedPaths = [];
  const restoreHintKey = 'tauth.restore.v1:http%3A%2F%2Flocalhost%3A8080:tenant-alpha';

  function createResponse(status, payload) {
    return {
      ok: status >= 200 && status < 300,
      status,
      json: function json() {
        return Promise.resolve(payload || {});
      },
    };
  }

  global.location = { origin: 'http://fallback-origin.test' };
  const storage = installStorageStub({ [restoreHintKey]: '1' });
  global.google = {
    accounts: {
      id: {
        initialize() {},
        renderButton() {},
        prompt() {},
      },
    },
  };
  global.fetch = function fetch(url) {
    const pathname = new URL(String(url), 'http://fallback-origin.test').pathname;
    requestedPaths.push(pathname);
    if (pathname === '/auth/session') {
      return Promise.resolve(createResponse(204));
    }
    return Promise.reject(new Error('unexpected fetch URL: ' + String(url)));
  };

  const hostElement = attachHostApi(new global.HTMLElement(), new Map());
  const authController = library.createAuthHeader(hostElement, createGoogleAuthConfig({
    googleClientId: 'stale-hint-bootstrap-client',
    tauthUrl: 'http://localhost:8080',
    tenantId: 'tenant-alpha',
  }));

  await flushAsync();
  await flushAsync();
  await flushAsync();

  assert.equal(requestedPaths.includes('/auth/session'), true, 'restore hint probes /auth/session');
  assert.equal(requestedPaths.includes('/me'), false, 'restore hint does not probe /me');
  assert.equal(
    requestedPaths.includes('/auth/refresh'),
    false,
    'anonymous session status does not call the refresh endpoint',
  );
  assert.equal(authController.state.status, 'unauthenticated');
  assert.equal(
    storage.getItem(restoreHintKey),
    null,
    'stale restore hint is cleared after confirmed unauthenticated fallback',
  );
});

test('createAuthHeader rejects tenant changes after initialization', async () => {
  resetEnvironment();
  const library = loadLibrary();
  global.location = { origin: 'http://fallback-origin.test' };
  global.google = {
    accounts: {
      id: {
        renderButton() {},
        initialize() {},
        prompt() {},
      },
    },
  };
  global.initAuthClient = function initAuthClient() {
    return Promise.resolve();
  };
  global.getCurrentUser = function getCurrentUser() {
    return Promise.resolve(null);
  };

  const hostElement = attachHostApi(new global.HTMLElement(), new Map());
  const authController = library.createAuthHeader(hostElement, createGoogleAuthConfig({
    googleClientId: 'tenant-lock-client',
    tauthUrl: 'http://localhost:8080',
    googleLoginPath: '/auth/login',
    tenantId: 'tenant-alpha',
  }));

  await flushAsync();
  await flushAsync();

  assert.throws(
    function rejectTenantChange() {
      authController.updateOptions(
        Object.assign({}, authController.state.options, {
          tenantId: 'tenant-beta',
        }),
      );
    },
    function verifyTenantChangeError(error) {
      assert.equal(error.code, 'mpr-ui.auth.tenant_id_change_unsupported');
      assert.match(
        error.message,
        /Tenant ID cannot change after auth controller initialization/,
      );
      assert.match(error.message, /tenant-alpha/);
      assert.match(error.message, /tenant-beta/);
      return true;
    },
  );
  assert.equal(
    authController.state.options.tenantId,
    'tenant-alpha',
    'controller retains the initialized tenant after rejecting a change',
  );
});

test('createAuthHeader ignores stale GIS callbacks after tauth-url change', async () => {
  resetEnvironment();
  const library = loadLibrary();
  const authenticatedProfile = {
    display: 'Mary Jackson',
    given_name: 'Mary',
    avatar_url: 'https://cdn.example.com/mary.png',
    user_email: 'mary@example.com',
  };
  const initializeCalls = [];
  const exchangeTenantCalls = [];
  let currentTenantId = null;
  let nonceCounter = 0;
  global.location = { origin: 'http://fallback-origin.test' };
  global.google = {
    accounts: {
      id: {
        initialize(config) {
          initializeCalls.push(config);
        },
        renderButton() {},
        prompt() {},
      },
    },
  };
  global.initAuthClient = function initAuthClient() {
    return Promise.resolve();
  };
  global.getCurrentUser = function getCurrentUser() {
    return Promise.resolve(null);
  };
  global.fetch = function fetch() {
    nonceCounter += 1;
    return Promise.resolve({
      ok: true,
      json: function json() {
        return Promise.resolve({ nonce: 'nonce-token-' + String(nonceCounter) });
      },
    });
  };
  global.setAuthTenantId = function setAuthTenantId(tenantId) {
    currentTenantId = tenantId;
  };
  global.exchangeGoogleCredential = function exchangeGoogleCredential() {
    exchangeTenantCalls.push(currentTenantId);
    return Promise.resolve(authenticatedProfile);
  };

  const hostElement = attachHostApi(new global.HTMLElement(), new Map());
  const authController = library.createAuthHeader(hostElement, createGoogleAuthConfig({
    googleClientId: 'gis-race-client',
    tauthUrl: 'http://localhost:8080',
    googleLoginPath: '/auth/login',
    tenantId: 'tenant-alpha',
  }));

  await flushAsync();
  await flushAsync();

  await authController.prepareGoogleNonce();
  await flushAsync();
  assert.ok(initializeCalls.length >= 1, 'initial GIS callback registered');
  const staleCallback = initializeCalls[0].callback;

  authController.updateOptions(
    Object.assign({}, authController.state.options, {
      tauthUrl: 'http://localhost:9090',
    }),
  );
  await flushAsync();
  await flushAsync();

  await authController.prepareGoogleNonce();
  await flushAsync();
  assert.ok(initializeCalls.length >= 2, 'updated GIS callback registered after auth options change');
  const currentCallback = initializeCalls[initializeCalls.length - 1].callback;

  staleCallback({ credential: 'stale-google-token' });
  await flushAsync();
  await flushAsync();

  assert.deepEqual(
    exchangeTenantCalls,
    [],
    'stale GIS callbacks do not start credential exchange after auth options change',
  );
  assert.equal(
    authController.state.profile,
    null,
    'stale GIS callbacks do not authenticate the controller',
  );

  currentCallback({ credential: 'fresh-google-token' });
  await flushAsync();
  await flushAsync();

  assert.deepEqual(
    exchangeTenantCalls,
    ['tenant-alpha'],
    'current GIS callback exchanges credentials against the initialized tenant configuration',
  );
  assert.deepEqual(
    authController.state.profile,
    authenticatedProfile,
    'current GIS callback still authenticates the controller after auth options change',
  );
  assert.equal(
    authController.state.options.tauthUrl,
    'http://localhost:9090',
    'controller keeps the updated tauth-url after the supported rebind',
  );
});

test('MU-432: mpr-header recovers authenticated state from the current session on first render', async () => {
  resetEnvironment();
  const recoveredProfile = {
    display: 'Ada Lovelace',
    given_name: 'Ada',
    avatar_url: 'https://cdn.example.com/avatar.png',
    user_email: 'ada@example.com',
  };
  global.google = {
    accounts: {
      id: {
        renderButton() {},
        initialize() {},
        prompt() {},
      },
    },
  };
  global.initAuthClient = function initAuthClient() {
    return Promise.resolve();
  };
  global.getCurrentUser = function getCurrentUser() {
    return Promise.resolve(recoveredProfile);
  };
  global.setAuthTenantId = function setAuthTenantId() {};

  loadLibrary();
  const harness = createHeaderElementHarness();
  const headerElement = harness.element;
  setGoogleAuthConfig(headerElement, {
    googleClientId: 'docker-demo-site',
    tenantId: 'tenant-demo',
  });

  headerElement.connectedCallback();
  await flushAsync();
  await flushAsync();

  const controller = headerElement.__headerController;
  assert.ok(controller, 'header controller initialized');
  const authController =
    controller && typeof controller.getAuthController === 'function'
      ? controller.getAuthController()
      : null;
  assert.ok(authController, 'auth controller attached to header');
  assert.deepEqual(
    authController.state.profile,
    recoveredProfile,
    'auth controller state recovers the current profile',
  );
  assert.equal(
    harness.root.classList.contains('mpr-header--authenticated'),
    true,
    'header root switches into the authenticated state after session recovery',
  );

  const authenticatedEvents = headerElement.__dispatchedEvents.filter(
    (eventEntry) => eventEntry.type === 'mpr-ui:auth:authenticated',
  );
  assert.equal(
    authenticatedEvents.length,
    1,
    'header emits exactly one authenticated event for recovered sessions',
  );
  assert.deepEqual(
    authenticatedEvents[0].detail,
    { profile: recoveredProfile },
    'authenticated event includes the recovered profile payload',
  );
});

test('MU-432: mpr-header ignores a recovered profile after an unauthenticated callback', async () => {
  resetEnvironment();
  const staleProfile = {
    display: 'Grace Hopper',
    given_name: 'Grace',
    avatar_url: 'https://cdn.example.com/grace.png',
    user_email: 'grace@example.com',
  };
  let authCallbacks = null;
  let currentUserCallCount = 0;
  let resolveRecoveredProfile;
  global.google = {
    accounts: {
      id: {
        renderButton() {},
        initialize() {},
        prompt() {},
      },
    },
  };
  global.initAuthClient = function initAuthClient(config) {
    authCallbacks = config;
    return Promise.resolve();
  };
  global.getCurrentUser = function getCurrentUser() {
    currentUserCallCount += 1;
    return new Promise(function waitForProfile(resolve) {
      resolveRecoveredProfile = resolve;
    });
  };
  global.setAuthTenantId = function setAuthTenantId() {};

  loadLibrary();
  const harness = createHeaderElementHarness();
  const headerElement = harness.element;
  setGoogleAuthConfig(headerElement, {
    googleClientId: 'docker-demo-site',
    tenantId: 'tenant-demo',
  });

  headerElement.connectedCallback();
  await flushAsync();

  assert.ok(authCallbacks, 'auth callbacks registered with initAuthClient');
  assert.equal(
    currentUserCallCount,
    1,
    'bootstrap requested the current user before any auth callback resolved',
  );

  authCallbacks.onUnauthenticated();
  resolveRecoveredProfile(staleProfile);
  await flushAsync();
  await flushAsync();

  const controller = headerElement.__headerController;
  assert.ok(controller, 'header controller initialized');
  const authController =
    controller && typeof controller.getAuthController === 'function'
      ? controller.getAuthController()
      : null;
  assert.ok(authController, 'auth controller attached to header');
  assert.equal(
    authController.state.profile,
    null,
    'stale profile recovery does not overwrite an unauthenticated callback',
  );
  assert.equal(
    harness.root.classList.contains('mpr-header--authenticated'),
    false,
    'header root stays unauthenticated after the auth watcher reports sign-out',
  );

  const authenticatedEvents = headerElement.__dispatchedEvents.filter(
    (eventEntry) => eventEntry.type === 'mpr-ui:auth:authenticated',
  );
  assert.equal(
    authenticatedEvents.length,
    0,
    'no authenticated event is emitted after an unauthenticated callback',
  );
});

test('MU-434: createAuthHeader reflects pending auth states on the host element', async () => {
  resetEnvironment();
  const library = loadLibrary();
  const authenticatedProfile = {
    display: 'Katherine Johnson',
    given_name: 'Katherine',
    avatar_url: 'https://cdn.example.com/katherine.png',
    user_email: 'katherine@example.com',
  };
  let resolveBootstrapInit;
  let resolveCredentialExchange;
  global.location = { origin: 'http://fallback-origin.test' };
  global.google = {
    accounts: {
      id: {
        renderButton() {},
        initialize() {},
        prompt() {},
      },
    },
  };
  global.initAuthClient = function initAuthClient() {
    return new Promise(function waitForBootstrap(resolve) {
      resolveBootstrapInit = resolve;
    });
  };
  global.getCurrentUser = function getCurrentUser() {
    return Promise.resolve(null);
  };
  global.setAuthTenantId = function setAuthTenantId() {};
  global.exchangeGoogleCredential = function exchangeGoogleCredential() {
    return new Promise(function waitForExchange(resolve) {
      resolveCredentialExchange = resolve;
    });
  };

  const hostElement = attachHostApi(new global.HTMLElement(), new Map());
  const authController = library.createAuthHeader(hostElement, createGoogleAuthConfig({
    googleClientId: 'transition-site',
    tauthUrl: 'http://localhost:8080',
    googleLoginPath: '/auth/login',
    tenantId: 'tenant-transition',
  }));

  assert.equal(
    authController.state.status,
    'bootstrapping',
    'controller starts in the bootstrapping state while initAuthClient is unresolved',
  );
  assert.equal(
    hostElement.getAttribute('data-mpr-auth-status'),
    'bootstrapping',
    'host element reflects the bootstrapping status',
  );

  resolveBootstrapInit();
  await flushAsync();
  await flushAsync();

  assert.equal(
    authController.state.status,
    'unauthenticated',
    'controller settles to unauthenticated after bootstrap resolves without a session',
  );
  assert.equal(
    hostElement.getAttribute('data-mpr-auth-status'),
    'unauthenticated',
    'host element reflects the settled unauthenticated status',
  );

  const exchangePromise = authController.handleCredential({
    credential: 'signed-id-token',
  }, 'transition-nonce');
  await flushAsync();

  assert.equal(
    authController.state.status,
    'authenticating',
    'controller enters authenticating while the credential exchange is in flight',
  );
  assert.equal(
    hostElement.getAttribute('data-mpr-auth-status'),
    'authenticating',
    'host element reflects the authenticating status',
  );

  resolveCredentialExchange(authenticatedProfile);
  await exchangePromise;
  await flushAsync();

  assert.equal(
    authController.state.status,
    'authenticated',
    'controller settles to authenticated after the credential exchange succeeds',
  );
  assert.equal(
    hostElement.getAttribute('data-mpr-auth-status'),
    'authenticated',
    'host element reflects the authenticated status',
  );
});

test('MPRUI.testing drives mounted header auth state through the auth controller', async () => {
  resetEnvironment();
  const authenticatedProfile = {
    display: 'Hedy Lamarr',
    given_name: 'Hedy',
    avatar_url: 'https://cdn.example.com/hedy.png',
    user_email: 'hedy@example.com',
  };
  global.location = { origin: 'http://fallback-origin.test' };
  global.google = {
    accounts: {
      id: {
        renderButton() {},
        initialize() {},
        prompt() {},
      },
    },
  };
  global.initAuthClient = function initAuthClient() {
    return Promise.resolve();
  };
  global.getCurrentUser = function getCurrentUser() {
    return Promise.resolve(null);
  };

  const library = loadLibrary();
  const harness = createHeaderElementHarness();
  const headerElement = harness.element;
  setGoogleAuthConfig(headerElement, {
    googleClientId: 'testing-client',
    tenantId: 'tenant-testing',
  });

  headerElement.connectedCallback();
  await flushAsync();
  await flushAsync();

  const authenticatedState = library.testing.authenticate(
    headerElement,
    authenticatedProfile,
  );
  assert.equal(authenticatedState.status, 'authenticated');
  assert.deepEqual(authenticatedState.profile, authenticatedProfile);
  assert.equal(headerElement.getAttribute('data-mpr-auth-status'), 'authenticated');
  assert.equal(
    harness.root.classList.contains('mpr-header--authenticated'),
    true,
    'testing authenticate refreshes the rendered header state',
  );

  const authenticatedEvents = headerElement.__dispatchedEvents.filter(
    (eventEntry) => eventEntry.type === 'mpr-ui:auth:authenticated',
  );
  assert.equal(
    authenticatedEvents.length,
    1,
    'testing authenticate emits the same authenticated event as normal auth',
  );

  const unauthenticatedState = library.testing.unauthenticate(headerElement);
  assert.equal(unauthenticatedState.status, 'unauthenticated');
  assert.equal(unauthenticatedState.profile, null);
  assert.equal(
    headerElement.getAttribute('data-mpr-auth-status'),
    'unauthenticated',
  );
});

test('MPRUI.testing rejects invalid auth test calls before mutating state', async () => {
  resetEnvironment();
  const library = loadLibrary();
  assert.throws(
    function rejectMissingHost() {
      library.testing.authenticate(null, { user_email: 'test@example.com' });
    },
    function verifyMissingHost(error) {
      assert.equal(error.code, 'mpr-ui.testing.auth_host_required');
      return true;
    },
  );

  const hostElement = attachHostApi(new global.HTMLElement(), new Map());
  assert.throws(
    function rejectMissingController() {
      library.testing.authenticate(hostElement, {
        user_email: 'test@example.com',
      });
    },
    function verifyMissingController(error) {
      assert.equal(error.code, 'mpr-ui.testing.auth_controller_missing');
      return true;
    },
  );

  const authController = library.createAuthHeader(hostElement, createGoogleAuthConfig({
    googleClientId: 'testing-client',
    tauthUrl: 'http://localhost:8080',
    tenantId: 'tenant-testing',
  }));

  assert.throws(
    function rejectMissingProfile() {
      library.testing.authenticate(authController, null);
    },
    function verifyMissingProfile(error) {
      assert.equal(error.code, 'mpr-ui.testing.auth_profile_required');
      return true;
    },
  );
  assert.equal(authController.state.status, 'bootstrapping');
});

test('MPRUI.testing exposes Google Identity driver helpers for integration stubs', () => {
  resetEnvironment();
  let autoCredentialEnabled = false;
  const library = loadLibrary();

  assert.equal(library.testing.googleIdentity.isDriverAvailable(), false);
  assert.throws(
    function rejectMissingDriver() {
      library.testing.googleIdentity.enableAutoCredentialOnClick();
    },
    function verifyMissingDriver(error) {
      assert.equal(error.code, 'mpr-ui.testing.google_identity_driver_missing');
      return true;
    },
  );

  global.google = {
    accounts: {
      id: {
        __mprUiTesting: {
          isInitialized: function isInitialized() {
            return false;
          },
          enableAutoCredentialOnClick: function enableAutoCredentialOnClick() {
            autoCredentialEnabled = true;
          },
        },
      },
    },
  };

  assert.equal(library.testing.googleIdentity.isDriverAvailable(), true);
  assert.equal(library.testing.googleIdentity.isInitialized(), false);
  library.testing.googleIdentity.enableAutoCredentialOnClick();
  assert.equal(autoCredentialEnabled, true);

  autoCredentialEnabled = false;
  global.google.accounts.id.__mprUiTesting = {
    isInitialized: function isInitialized() {
      return true;
    },
    getInitializedNonce: function getInitializedNonce() {
      return 'testing-nonce';
    },
    getInitializeCallCount: function getInitializeCallCount() {
      return 2;
    },
    enableAutoCredentialOnClick: function enableAutoCredentialOnClick() {
      autoCredentialEnabled = true;
    },
  };

  assert.equal(library.testing.googleIdentity.isInitialized(), true);
  assert.equal(library.testing.googleIdentity.getInitializedNonce(), 'testing-nonce');
  assert.equal(library.testing.googleIdentity.getInitializeCallCount(), 2);
  library.testing.googleIdentity.enableAutoCredentialOnClick();
  assert.equal(autoCredentialEnabled, true);
});

test('MU-434: mpr-header holds the auth transition screen until the configured app-ready event arrives', async () => {
  resetEnvironment();
  const authenticatedProfile = {
    display: 'Annie Easley',
    given_name: 'Annie',
    avatar_url: 'https://cdn.example.com/annie.png',
    user_email: 'annie@example.com',
  };
  let resolveCredentialExchange;
  global.location = { origin: 'http://fallback-origin.test' };
  global.google = {
    accounts: {
      id: {
        renderButton() {},
        initialize() {},
        prompt() {},
      },
    },
  };
  global.initAuthClient = function initAuthClient() {
    return Promise.resolve();
  };
  global.getCurrentUser = function getCurrentUser() {
    return Promise.resolve(null);
  };
  global.setAuthTenantId = function setAuthTenantId() {};
  global.exchangeGoogleCredential = function exchangeGoogleCredential() {
    return new Promise(function waitForExchange(resolve) {
      resolveCredentialExchange = resolve;
    });
  };

  loadLibrary();
  const harness = createHeaderElementHarness();
  const headerElement = harness.element;
  setGoogleAuthConfig(headerElement, {
    googleClientId: 'transition-site',
    tenantId: 'tenant-transition',
  });
  headerElement.setAttribute(
    'auth-transition',
    JSON.stringify({
      title: 'Opening workspace',
      message: 'Loading your authenticated app surface.',
      completionEvent: 'demo:app-ready',
    }),
  );

  headerElement.connectedCallback();
  await flushAsync();
  await flushAsync();

  const controller = headerElement.__headerController;
  assert.ok(controller, 'header controller initialized');
  const authController =
    controller && typeof controller.getAuthController === 'function'
      ? controller.getAuthController()
      : null;
  assert.ok(authController, 'auth controller attached to the header');

  const exchangePromise = authController.handleCredential({
    credential: 'signed-id-token',
  }, 'transition-nonce');
  await flushAsync();

  resolveCredentialExchange(authenticatedProfile);
  await exchangePromise;
  await flushAsync();
  await flushAsync();

  assert.equal(
    harness.authTransitionTitle.textContent,
    'Opening workspace',
    'transition screen renders the configured title',
  );
  assert.equal(
    harness.authTransitionMessage.textContent,
    'Loading your authenticated app surface.',
    'transition screen renders the configured message',
  );
  assert.equal(
    harness.authTransition.getAttribute('data-mpr-visible'),
    'true',
    'transition screen stays visible after authentication while the app-ready event has not fired',
  );
  assert.equal(
    harness.root.classList.contains('mpr-header--auth-transition-active'),
    true,
    'header root enters the auth-transition-active state while waiting for the app-ready event',
  );

  global.document.dispatchEvent(
    new global.CustomEvent('demo:app-ready', { detail: { source: 'test' } }),
  );
  await flushAsync();

  assert.equal(
    harness.authTransition.getAttribute('data-mpr-visible'),
    'false',
    'transition screen hides after the configured app-ready event fires',
  );
  assert.equal(
    harness.root.classList.contains('mpr-header--auth-transition-active'),
    false,
    'header root clears the auth-transition-active state after the app-ready event',
  );

  headerElement.setAttribute('brand-label', 'Workspace');
  await flushAsync();

  assert.equal(
    harness.authTransition.getAttribute('data-mpr-visible'),
    'false',
    'transition screen stays hidden after ordinary header updates once the completion event already fired',
  );
  assert.equal(
    harness.root.classList.contains('mpr-header--auth-transition-active'),
    false,
    'header root stays out of the auth-transition-active state after ordinary header updates',
  );
});

test('mpr-header redirects after sign-in and holds the auth transition while navigation is pending', async () => {
  resetEnvironment();
  const authenticatedProfile = {
    display: 'Mary Jackson',
    given_name: 'Mary',
    avatar_url: 'https://cdn.example.com/mary.png',
    user_email: 'mary@example.com',
  };
  let resolveCredentialExchange;
  const locationCalls = [];
  global.location = {
    origin: 'http://fallback-origin.test',
    assign: function assign(url) {
      locationCalls.push(url);
    },
  };
  global.google = {
    accounts: {
      id: {
        renderButton() {},
        initialize() {},
        prompt() {},
      },
    },
  };
  global.initAuthClient = function initAuthClient() {
    return Promise.resolve();
  };
  global.getCurrentUser = function getCurrentUser() {
    return Promise.resolve(null);
  };
  global.setAuthTenantId = function setAuthTenantId() {};
  global.exchangeGoogleCredential = function exchangeGoogleCredential() {
    return new Promise(function waitForExchange(resolve) {
      resolveCredentialExchange = resolve;
    });
  };

  loadLibrary();
  const harness = createHeaderElementHarness();
  const headerElement = harness.element;
  setGoogleAuthConfig(headerElement, {
    googleClientId: 'redirect-site',
    tenantId: 'tenant-redirect',
  });
  headerElement.setAttribute('sign-in-redirect-url', '/app');
  headerElement.setAttribute(
    'auth-transition',
    JSON.stringify({
      title: 'Opening workspace',
      message: 'Preparing your authenticated workspace.',
    }),
  );

  headerElement.connectedCallback();
  await flushAsync();
  await flushAsync();

  const controller = headerElement.__headerController;
  assert.ok(controller, 'header controller initialized');
  const authController =
    controller && typeof controller.getAuthController === 'function'
      ? controller.getAuthController()
      : null;
  assert.ok(authController, 'auth controller attached to the header');

  const exchangePromise = authController.handleCredential({
    credential: 'signed-id-token',
  }, 'redirect-nonce');
  await flushAsync();

  assert.equal(
    harness.authTransition.getAttribute('data-mpr-visible'),
    'true',
    'transition screen appears while credential exchange is in flight',
  );

  resolveCredentialExchange(authenticatedProfile);
  await exchangePromise;
  await flushAsync();
  await flushAsync();

  assert.deepEqual(
    locationCalls,
    ['/app'],
    'mpr-ui redirects to the configured authenticated target after sign-in',
  );
  assert.equal(
    harness.authTransition.getAttribute('data-mpr-visible'),
    'true',
    'transition screen stays visible while the configured redirect is pending',
  );
  assert.equal(
    harness.root.classList.contains('mpr-header--auth-transition-active'),
    true,
    'header root remains in auth-transition-active state during redirect handoff',
  );
});

test('F007: password login uses the owning header post-sign-in redirect', async () => {
  resetEnvironment();
  const locationCalls = [];
  global.location = {
    origin: 'http://fallback-origin.test',
    assign: function assign(url) {
      locationCalls.push(url);
    },
  };
  global.initAuthClient = function initAuthClient() {
    return Promise.resolve();
  };
  global.getCurrentUser = function getCurrentUser() {
    return Promise.resolve(null);
  };
  global.setAuthTenantId = function setAuthTenantId() {};
  global.fetch = function submitPasswordLogin() {
    return Promise.resolve({
      ok: true,
      status: 200,
      json: function profilePayload() {
        return Promise.resolve({
          user_id: 'password-redirect-user',
          user_email: 'redirect@example.com',
          display: 'Password Redirect User',
        });
      },
    });
  };

  loadLibrary();
  const harness = createHeaderElementHarness();
  const headerElement = harness.element;
  headerElement.setAttribute(
    'auth-config',
    JSON.stringify(
      createPasswordAccountAuthConfig({
        tauthUrl: 'https://auth.redirect.test',
        tenantId: 'password-redirect-tenant',
      }),
    ),
  );
  headerElement.setAttribute('sign-in-redirect-url', '/app');
  headerElement.connectedCallback();
  await flushAsync();

  const authController = headerElement.__headerController.getAuthController();
  await authController.performPasswordAction('login', {
    email: 'redirect@example.com',
    password: 'redirect-secret',
  });
  await flushAsync();

  assert.deepEqual(locationCalls, ['/app']);
  assert.equal(
    JSON.stringify(headerElement.__dispatchedEvents).includes('redirect-secret'),
    false,
  );
});

test('mpr-header does not redirect for app-dispatched auth events', async () => {
  resetEnvironment();
  const locationCalls = [];
  global.location = {
    origin: 'http://fallback-origin.test',
    assign: function assign(url) {
      locationCalls.push(url);
    },
  };
  global.google = {
    accounts: {
      id: {
        renderButton() {},
        initialize() {},
        prompt() {},
      },
    },
  };
  global.initAuthClient = function initAuthClient() {
    return Promise.resolve();
  };
  global.getCurrentUser = function getCurrentUser() {
    return Promise.resolve(null);
  };
  global.setAuthTenantId = function setAuthTenantId() {};

  loadLibrary();
  const harness = createHeaderElementHarness();
  const headerElement = harness.element;
  setGoogleAuthConfig(headerElement, {
    googleClientId: 'external-event-site',
    tenantId: 'tenant-external-event',
  });
  headerElement.setAttribute('sign-in-redirect-url', '/app');
  headerElement.setAttribute(
    'auth-transition',
    JSON.stringify({
      title: 'Opening workspace',
      message: 'Preparing your authenticated workspace.',
    }),
  );

  headerElement.connectedCallback();
  await flushAsync();
  await flushAsync();

  headerElement.dispatchEvent(
    new global.CustomEvent('mpr-ui:auth:status-change', {
      detail: {
        status: 'authenticating',
        previousStatus: 'unauthenticated',
      },
    }),
  );
  headerElement.dispatchEvent(
    new global.CustomEvent('mpr-ui:auth:authenticated', {
      detail: { profile: { user_email: 'external@example.com' } },
    }),
  );
  await flushAsync();

  assert.deepEqual(
    locationCalls,
    [],
    'external app-owned auth events do not trigger the shared sign-in redirect',
  );
  assert.equal(
    harness.authTransition.getAttribute('data-mpr-visible'),
    'false',
    'transition screen remains controlled by the auth controller state',
  );
});

test('mpr-header does not apply sign-in redirect on restored authenticated sessions', async () => {
  resetEnvironment();
  const authenticatedProfile = {
    display: 'Dorothy Vaughan',
    given_name: 'Dorothy',
    avatar_url: 'https://cdn.example.com/dorothy.png',
    user_email: 'dorothy@example.com',
  };
  const locationCalls = [];
  global.location = {
    origin: 'http://fallback-origin.test',
    assign: function assign(url) {
      locationCalls.push(url);
    },
  };
  global.google = {
    accounts: {
      id: {
        renderButton() {},
        initialize() {},
        prompt() {},
      },
    },
  };
  global.initAuthClient = function initAuthClient() {
    return Promise.resolve();
  };
  global.getCurrentUser = function getCurrentUser() {
    return Promise.resolve(authenticatedProfile);
  };
  global.setAuthTenantId = function setAuthTenantId() {};

  loadLibrary();
  const harness = createHeaderElementHarness();
  const headerElement = harness.element;
  setGoogleAuthConfig(headerElement, {
    googleClientId: 'restore-site',
    tenantId: 'tenant-restore',
  });
  headerElement.setAttribute('sign-in-redirect-url', '/app');
  headerElement.setAttribute(
    'auth-transition',
    JSON.stringify({
      title: 'Opening workspace',
      message: 'Preparing your authenticated workspace.',
    }),
  );

  headerElement.connectedCallback();
  await flushAsync();
  await flushAsync();

  const controller = headerElement.__headerController;
  assert.ok(controller, 'header controller initialized');
  const authController =
    controller && typeof controller.getAuthController === 'function'
      ? controller.getAuthController()
      : null;
  assert.ok(authController, 'auth controller attached to the header');

  assert.equal(
    authController.state.status,
    'authenticated',
    'restored session reaches authenticated state',
  );
  assert.deepEqual(
    locationCalls,
    [],
    'mpr-ui leaves already-authenticated public pages in place',
  );
  assert.equal(
    harness.authTransition.getAttribute('data-mpr-visible'),
    'false',
    'transition screen hides when restored auth settles without a sign-in handoff',
  );
  assert.equal(
    harness.root.classList.contains('mpr-header--auth-transition-active'),
    false,
    'header root does not enter redirect handoff state for session restore',
  );
});

test('mpr-header rejects unsafe sign-in redirect URLs', () => {
  const rejectedRedirectUrls = [
    'javascript:alert(1)',
    'https://evil.example/app',
    '//evil.example/app',
    'mailto:user@example.com',
    'tel:+16502651193',
    '#app',
  ];

  rejectedRedirectUrls.forEach(function assertRejectedRedirect(signInRedirectUrl) {
    resetEnvironment();
    global.location = {
      origin: 'https://app.example.com',
      href: 'https://app.example.com/login',
    };
    loadLibrary();
    const harness = createHeaderElementHarness();
    const headerElement = harness.element;
    headerElement.setAttribute('sign-in-redirect-url', signInRedirectUrl);

    assert.throws(
      function connectHeader() {
        headerElement.connectedCallback();
      },
      { message: 'mpr-ui.header.invalid_sign_in_redirect_url' },
      signInRedirectUrl,
    );
  });
});

test('mpr-header accepts same-origin sign-in redirect URLs', () => {
  const acceptedRedirectUrls = [
    '/app',
    'dashboard',
    'https://app.example.com/app?workspace=main#ready',
  ];

  acceptedRedirectUrls.forEach(function assertAcceptedRedirect(signInRedirectUrl) {
    resetEnvironment();
    global.location = {
      origin: 'https://app.example.com',
      href: 'https://app.example.com/login',
    };
    loadLibrary();
    const harness = createHeaderElementHarness();
    const headerElement = harness.element;
    headerElement.setAttribute('sign-in-redirect-url', signInRedirectUrl);

    assert.doesNotThrow(function connectHeader() {
      headerElement.connectedCallback();
    }, signInRedirectUrl);
  });
});

test('mpr-footer reflects attributes and slot content', () => {
  resetEnvironment();
  loadLibrary();
  const harness = createFooterElementHarness();
  const footerElement = harness.element;

  const menuPrefixSlot = createSlotNode('Menu Prefix Slot');
  const legalSlot = createSlotNode('Legal Slot');
  footerElement.__setSlotNodes({
    'menu-prefix': [menuPrefixSlot],
    legal: [legalSlot],
  });

  const menu = {
    label: 'Sites',
    placement: 'top',
    sections: [
      {
        id: 'platform',
        label: 'Platform',
        mode: 'static',
        links: [{ label: 'Docs', href: '#docs' }],
      },
    ],
  };

  footerElement.setAttribute('prefix-text', 'Crafted by');
  footerElement.setAttribute('privacy-link-label', 'Policy Center');
  footerElement.setAttribute('menu', JSON.stringify(menu));
  footerElement.setAttribute(
    'horizontal-links',
    JSON.stringify({
      alignment: 'left',
      links: [
        { label: 'Privacy', href: '/privacy' },
        { label: 'Terms', href: '/terms', target: '_blank' },
      ],
    }),
  );
  footerElement.setAttribute('privacy-modal-content', '<p>Policy</p>');

  footerElement.connectedCallback();

  assert.equal(footerElement.attributes['prefix-text'], 'Crafted by');
  assert.equal(footerElement.getAttribute('prefix-text'), 'Crafted by');
  assert.equal(footerElement.dataset.prefixText, 'Crafted by');
  assert.ok(footerElement.dataset.menu, 'menu attribute should reflect into dataset');
  const controllerConfig =
    footerElement.__footerController &&
    footerElement.__footerController.getConfig
      ? footerElement.__footerController.getConfig()
      : null;
  const controllerPrefix = controllerConfig && controllerConfig.prefixText;
  assert.equal(
    controllerPrefix,
    'Crafted by',
    'controller config reflects custom prefix text',
  );
  assert.equal(controllerConfig && controllerConfig.menu.label, 'Sites');
  assert.equal(controllerConfig && controllerConfig.menu.placement, 'top');
  assert.equal(controllerConfig && controllerConfig.menu.sections.length, 1);
  assert.equal(controllerConfig && controllerConfig.menu.sections[0].id, 'platform');
  assert.equal(controllerConfig && controllerConfig.menu.sections[0].mode, 'static');
  assert.equal(
    controllerConfig && controllerConfig.menu.sections[0].links[0].href,
    '#docs',
  );
  assert.equal(
    controllerConfig && controllerConfig.privacyModalContent,
    '<p>Policy</p>',
    'privacy modal content reflected into controller config',
  );
  assert.match(
    footerElement.innerHTML,
    /<mpr-dropdown data-mpr-footer="dropdown"/,
    'footer renders the shared dropdown element',
  );
  assert.deepEqual(
    controllerConfig && controllerConfig.horizontalLinks,
    {
      alignment: 'left',
      links: [
        {
          label: 'Privacy',
          href: '/privacy',
          url: '/privacy',
          target: '',
          rel: '',
        },
        {
          label: 'Terms',
          href: '/terms',
          url: '/terms',
          target: '_blank',
          rel: '',
        },
      ],
    },
    'horizontal-links parsed into controller config',
  );
  assert.match(
    harness.horizontalLinks.innerHTML,
    /<a href="\/privacy">Privacy<\/a>/,
    'footer horizontal links render anchor markup',
  );
  assert.match(
    harness.horizontalLinks.innerHTML,
    /<a href="\/terms" target="_blank" rel="noopener noreferrer">Terms<\/a>/,
    'footer horizontal links default rel for _blank',
  );
  assert.equal(
    harness.horizontalLinks.getAttribute('data-mpr-align'),
    'left',
    'footer horizontal links alignment reflected on the row container',
  );
  footerElement.setAttribute('prefix-text', 'Updated by');
  const updatedConfig =
    footerElement.__footerController &&
    footerElement.__footerController.getConfig
      ? footerElement.__footerController.getConfig()
      : null;
  assert.equal(
    updatedConfig && updatedConfig.prefixText,
    'Updated by',
    'prefix text updates via attribute reflection',
  );
  assert.ok(
    harness.brandContainer.children.indexOf(menuPrefixSlot) !== -1,
    'menu-prefix slot appended to brand container',
  );
  assert.ok(
    harness.legal.children.indexOf(legalSlot) !== -1,
    'legal slot appended to center container',
  );
});

test('MU-372: mpr-footer mirrors base-class utilities onto the host for non-sticky layouts without dropping internal footer chrome classes', () => {
  resetEnvironment();
  loadLibrary();
  const harness = createFooterElementHarness();
  const footerElement = harness.element;

  footerElement.setAttribute('base-class', 'mpr-footer mt-auto footer-shell');
  footerElement.setAttribute('sticky', 'false');
  footerElement.setAttribute('size', 'small');
  footerElement.connectedCallback();

  assert.equal(
    footerElement.dataset.baseClass,
    'mpr-footer mt-auto footer-shell',
    'base-class attribute reflects onto the host dataset',
  );
  assert.equal(
    footerElement.classList.contains('mt-auto'),
    true,
    'host receives flex utility classes from base-class',
  );
  assert.equal(
    footerElement.classList.contains('footer-shell'),
    true,
    'host receives additional user classes from base-class',
  );
  assert.equal(
    harness.root.className,
    'mpr-footer mt-auto footer-shell mpr-footer--small',
    'internal footer root preserves chrome and size classes',
  );
});

test('MU-372 follow-up: sticky footers keep base-class utilities off the host element', () => {
  resetEnvironment();
  loadLibrary();
  const harness = createFooterElementHarness();
  const footerElement = harness.element;

  footerElement.setAttribute('base-class', 'mpr-footer mt-auto footer-shell');
  footerElement.connectedCallback();

  assert.equal(
    footerElement.classList.contains('mt-auto'),
    false,
    'sticky footer host does not receive layout utility classes from base-class',
  );
  assert.equal(
    footerElement.classList.contains('footer-shell'),
    false,
    'sticky footer host does not receive extra root styling classes from base-class',
  );
  assert.equal(
    harness.root.className,
    'mpr-footer mt-auto footer-shell',
    'rendered footer root still receives base-class styling',
  );
});

test('MU-372 follow-up: mpr-footer cleanup keeps caller-owned host classes when base-class changes', () => {
  resetEnvironment();
  loadLibrary();
  const harness = createFooterElementHarness();
  const footerElement = harness.element;

  footerElement.classList.add('footer-shell');
  footerElement.setAttribute('sticky', 'false');
  footerElement.setAttribute('base-class', 'mpr-footer footer-shell mt-auto');
  footerElement.connectedCallback();

  assert.equal(
    footerElement.classList.contains('footer-shell'),
    true,
    'pre-existing host class remains present after footer render',
  );
  assert.equal(
    footerElement.classList.contains('mt-auto'),
    true,
    'component-managed host utility class is applied during render',
  );

  footerElement.setAttribute('base-class', 'mpr-footer footer-shell');

  assert.equal(
    footerElement.classList.contains('footer-shell'),
    true,
    'caller-owned host class survives base-class updates',
  );
  assert.equal(
    footerElement.classList.contains('mt-auto'),
    false,
    'component-managed host class is removed when no longer requested',
  );

  footerElement.disconnectedCallback();

  assert.equal(
    footerElement.classList.contains('footer-shell'),
    true,
    'caller-owned host class survives footer teardown',
  );
});

test('MU-133: mpr-footer suppresses privacy link markup when privacy-link-hidden is true', () => {
  resetEnvironment();
  loadLibrary();
  const harness = createFooterElementHarness({ includeMenu: false });
  const footerElement = harness.element;
  footerElement.setAttribute('privacy-link-hidden', 'true');
  footerElement.setAttribute('privacy-modal-content', '<p>Policy</p>');

  footerElement.connectedCallback();

  const controllerConfig =
    footerElement.__footerController &&
    footerElement.__footerController.getConfig
      ? footerElement.__footerController.getConfig()
      : null;

  assert.ok(controllerConfig, 'controller config should be available');
  assert.equal(
    controllerConfig.privacyLinkHidden,
    true,
    'controller config records privacyLinkHidden',
  );
  assert.doesNotMatch(
    footerElement.innerHTML,
    /data-mpr-footer="privacy-link"/,
    'privacy link markup is omitted',
  );
  assert.doesNotMatch(
    footerElement.innerHTML,
    /data-mpr-footer="privacy-modal"/,
    'privacy modal markup is omitted when the privacy link is hidden',
  );
});

test('mpr-footer renders static text when menu is missing', () => {
  resetEnvironment();
  loadLibrary();
  const harness = createFooterElementHarness({ includeMenu: false });
  const footerElement = harness.element;
  footerElement.connectedCallback();

  const controllerConfig =
    footerElement.__footerController &&
    footerElement.__footerController.getConfig
      ? footerElement.__footerController.getConfig()
      : null;

  assert.ok(controllerConfig, 'controller config should be available');
  assert.strictEqual(controllerConfig.menu, null, 'menu should be disabled');
  assert.doesNotMatch(
    footerElement.innerHTML,
    /<mpr-dropdown/,
    'shared dropdown should be omitted when the menu is missing',
  );
  assert.ok(
    controllerConfig.prefixText && controllerConfig.prefixText.length > 0,
    'prefix text should still render when the menu is disabled',
  );
});

test('mpr-footer ignores legacy attributes', () => {
  const legacyCases = [
    {
      name: 'links',
      applyAttributes: function applyAttributes(footerElement) {
        footerElement.setAttribute(
          'links',
          JSON.stringify([{ label: 'Legacy', url: '#legacy' }]),
        );
      },
      assertOutcome: function assertOutcome(controllerConfig) {
        assert.strictEqual(controllerConfig.menu, null, 'links should not set menu');
      },
    },
  ];

  for (const legacyCase of legacyCases) {
    resetEnvironment();
    loadLibrary();
    const footerHarness = createFooterElementHarness();
    const footerElement = footerHarness.element;
    legacyCase.applyAttributes(footerElement);
    footerElement.connectedCallback();
    const controllerConfig =
      footerElement.__footerController &&
      footerElement.__footerController.getConfig
        ? footerElement.__footerController.getConfig()
        : null;
    assert.ok(controllerConfig, 'controller config should be available');
    legacyCase.assertOutcome(controllerConfig);
  }
});

test('mpr-footer logs legacy attributes and config keys', () => {
  const legacyAttributeErrorCode = 'mpr-ui.dsl.legacy_attribute';
  const legacyCases = [
    {
      name: 'links',
      expectedCode: legacyAttributeErrorCode,
      expectedToken: 'links',
      applyAttributes: function applyAttributes(footerElement) {
        footerElement.setAttribute(
          'links',
          JSON.stringify([{ label: 'Legacy', url: '#legacy' }]),
        );
      },
    },
    {
      name: 'theme-mode',
      expectedCode: legacyAttributeErrorCode,
      expectedToken: 'theme-mode',
      applyAttributes: function applyAttributes(footerElement) {
        footerElement.setAttribute('theme-mode', 'light');
      },
    },
  ];

  for (const legacyCase of legacyCases) {
    resetEnvironment();
    const capture = captureConsoleErrors();
    try {
      loadLibrary();
      const footerHarness = createFooterElementHarness();
      const footerElement = footerHarness.element;
      legacyCase.applyAttributes(footerElement);
      footerElement.connectedCallback();
      const matched = capture.messages.some(
        (message) =>
          message.indexOf(legacyCase.expectedCode) !== -1 &&
          message.indexOf(legacyCase.expectedToken) !== -1,
      );
      assert.ok(
        matched,
        'expected legacy DSL log for ' + legacyCase.name,
      );
    } finally {
      capture.restore();
    }
  }
});

test('mpr-footer rejects obsolete theme selector config', () => {
  for (const selector of ['themeSwitcher', 'variant']) {
    resetEnvironment();
    loadLibrary();
    const { element } = createFooterElementHarness();
    element.setAttribute('theme-config', JSON.stringify({ [selector]: 'toggle' }));
    element.connectedCallback();
    assert.equal(element.getAttribute('data-mpr-theme-control-error'), 'mpr-ui.theme-control.invalid_config');
    assert.equal(element.getAttribute('data-mpr-footer-error'), 'mpr-ui.theme-control.invalid_config');
    assert.equal(element.__footerController, null);
  }
});

test('mpr-footer renders a shared dropdown without Bootstrap integration', () => {
  resetEnvironment();
  loadLibrary();
  let bootstrapCalls = 0;
  global.bootstrap = {
    Dropdown: {
      getOrCreateInstance() {
        bootstrapCalls += 1;
      },
    },
  };
  const harness = createFooterElementHarness();
  const footerElement = harness.element;
  footerElement.setAttribute(
    'menu',
    JSON.stringify({
      label: 'Sites',
      placement: 'top',
      sections: [
        {
          id: 'platform',
          label: 'Platform',
          mode: 'static',
          links: [{ label: 'Docs', href: '#docs' }],
        },
      ],
    }),
  );
  footerElement.connectedCallback();
  assert.match(footerElement.innerHTML, /<mpr-dropdown/);
  assert.doesNotMatch(footerElement.innerHTML, /data-bs-toggle/);
  assert.strictEqual(bootstrapCalls, 0, 'Bootstrap dropdown helper should not be invoked');
  delete global.bootstrap;
});

test('mpr-theme-toggle custom element toggles theme mode', () => {
  resetEnvironment();
  const library = loadLibrary();
  const harness = createThemeToggleElementHarness();
  harness.element.setAttribute(
    'theme-control',
    JSON.stringify({ kind: 'switch', choices: { off: 'light', on: 'dark' } }),
  );
  harness.element.setAttribute(
    'theme-config',
    JSON.stringify({ initialMode: 'light' }),
  );
  harness.element.connectedCallback();
  assert.equal(library.getThemeMode(), 'light');
  harness.control.dispatchEvent({ type: 'click' });
  assert.equal(
    library.getThemeMode(),
    'dark',
    'clicking the control toggles the global theme mode',
  );
});

test('mpr-theme-toggle ignores legacy theme-mode attribute', () => {
  const legacyCases = [
    { attribute: 'theme-mode', value: 'light', expectedMode: 'dark' },
  ];

  legacyCases.forEach((legacyCase) => {
    resetEnvironment();
    const library = loadLibrary();
    const harness = createThemeToggleElementHarness();
    harness.element.setAttribute(legacyCase.attribute, legacyCase.value);
    harness.element.connectedCallback();
    assert.equal(
      library.getThemeMode(),
      legacyCase.expectedMode,
      'theme-mode attribute should not override the initial mode',
    );
  });
});

test('mpr-theme-toggle logs legacy attributes', () => {
  const legacyAttributeErrorCode = 'mpr-ui.dsl.legacy_attribute';
  const legacyCases = [
    { name: 'theme-mode', value: 'light' },
  ];

  legacyCases.forEach((legacyCase) => {
    resetEnvironment();
    const capture = captureConsoleErrors();
    try {
      loadLibrary();
      const harness = createThemeToggleElementHarness();
      harness.element.setAttribute('theme-mode', legacyCase.value);
      harness.element.connectedCallback();
      const matched = capture.messages.some(
        (message) =>
          message.indexOf(legacyAttributeErrorCode) !== -1 &&
          message.indexOf('theme-mode') !== -1,
      );
      assert.ok(
        matched,
        'expected legacy DSL log for ' + legacyCase.name,
      );
    } finally {
      capture.restore();
    }
  });
});

test('mpr-auth-provider-chooser renders configured providers compactly in order', () => {
  resetEnvironment();
  loadLibrary();
  const { element } = createAuthProviderChooserHarness(['apple', 'google', 'email']);

  element.connectedCallback();

  assert.equal(
    element.getAttribute('data-mpr-auth-provider-layout'),
    'chooser',
    'three providers render as chooser layout',
  );
  assert.equal(
    element.getAttribute('data-mpr-auth-provider-email-expanded'),
    'false',
    'email form stays collapsed until the email provider is selected',
  );
  const providerButtons = findStubNodesByAttribute(element, 'data-mpr-auth-provider');
  assert.deepEqual(
    providerButtons.map(function providerId(button) {
      return button.getAttribute('data-mpr-auth-provider');
    }),
    ['apple', 'google', 'email'],
    'provider button order follows the explicit providers attribute',
  );
  assert.deepEqual(
    providerButtons.map(function providerLabel(button) {
      return button.getAttribute('aria-label');
    }),
    ['Continue with Apple', 'Continue with Google', 'Continue with email'],
    'provider buttons use compact continue labels',
  );
  assert.deepEqual(
    findStubNodesByAttribute(element, 'data-mpr-auth-provider-mark').map(
      function providerMark(mark) {
        return mark.getAttribute('data-mpr-auth-provider-mark');
      },
    ),
    ['apple', 'google', 'email'],
    'provider buttons include decorative provider marks',
  );
  assert.deepEqual(
    findStubNodesByAttribute(element, 'data-mpr-auth-provider-label').map(
      function providerLabel(label) {
        return label.textContent;
      },
    ),
    ['Continue with Apple', 'Continue with Google', 'Continue with email'],
    'provider labels remain visible text inside the button',
  );
  assert.equal(
    findStubNodesByAttribute(element, 'data-mpr-auth-provider-chooser', 'email-panel').length,
    0,
    'collapsed email form does not occupy the compact provider stack',
  );
});

test('mpr-auth-provider-chooser supports icon-row provider actions', () => {
  resetEnvironment();
  loadLibrary();
  const { element } = createAuthProviderChooserHarness(
    ['apple', 'google', 'email'],
    { variant: 'icon-row' },
  );

  element.connectedCallback();

  assert.equal(
    element.getAttribute('data-mpr-auth-provider-variant'),
    'icon-row',
    'icon-row variant is reflected on the host',
  );
  assert.equal(
    getStubNodeByAttribute(element, 'data-mpr-auth-provider-chooser', 'root')
      .getAttribute('data-mpr-auth-provider-variant'),
    'icon-row',
    'icon-row variant is reflected on the rendered root',
  );
  assert.deepEqual(
    findStubNodesByAttribute(element, 'data-mpr-auth-provider-mark').map(
      function providerMark(mark) {
        return mark.getAttribute('data-mpr-auth-provider-mark');
      },
    ),
    ['apple', 'google', 'email'],
    'icon-row still renders all provider marks',
  );
  assert.deepEqual(
    findStubNodesByAttribute(element, 'data-mpr-auth-provider').map(
      function providerLabel(button) {
        return button.getAttribute('aria-label');
      },
    ),
    ['Continue with Apple', 'Continue with Google', 'Continue with email'],
    'icon-row keeps accessible provider labels',
  );
});

test('mpr-auth-provider-chooser expands email in place and omits credentials from events', () => {
  resetEnvironment();
  loadLibrary();
  const { element } = createAuthProviderChooserHarness(['apple', 'google', 'email']);

  element.connectedCallback();
  const emailButton = getStubNodeByAttribute(element, 'data-mpr-auth-provider', 'email');
  emailButton.dispatchEvent({ type: 'click', preventDefault() {} });

  assert.equal(
    element.getAttribute('data-mpr-auth-provider-selected'),
    'email',
    'email selection is reflected as provider state only',
  );
  assert.equal(
    element.getAttribute('data-mpr-auth-provider-email-expanded'),
    'true',
    'email selection expands the inline email form',
  );
  assert.equal(
    getStubNodeByAttribute(element, 'data-mpr-auth-provider-chooser', 'email-panel')
      .getAttribute('id'),
    emailButton.getAttribute('aria-controls'),
    'email button controls the inline email panel',
  );
  const submitForm = getStubNodeByAttribute(
    element,
    'data-mpr-auth-provider-email',
    'form',
  );
  const emailInput = getStubNodeByAttribute(
    element,
    'data-mpr-auth-provider-field',
    'email',
  );
  const passwordInput = getStubNodeByAttribute(
    element,
    'data-mpr-auth-provider-field',
    'password',
  );
  emailInput.value = 'operator@example.com';
  passwordInput.value = 'correct-horse-battery-staple';
  submitForm.dispatchEvent({ type: 'submit', preventDefault() {} });

  const submitEvents = element.__dispatchedEvents.filter(function keepSubmitEvent(eventEntry) {
    return eventEntry.type === 'mpr-auth-provider:email-submit';
  });
  assert.equal(submitEvents.length, 1, 'email submit emits one provider event');
  assert.deepEqual(
    submitEvents[0].detail,
    { provider: 'email', action: 'login' },
    'email submit event carries no raw email or password value',
  );
  assert.equal(
    JSON.stringify(submitEvents[0].detail).indexOf('correct-horse-battery-staple'),
    -1,
    'email submit detail does not leak the password',
  );
});

test('mpr-auth-provider-chooser collapses email when a different provider is selected', () => {
  resetEnvironment();
  loadLibrary();
  const { element } = createAuthProviderChooserHarness(['apple', 'google', 'email']);

  element.connectedCallback();
  getStubNodeByAttribute(element, 'data-mpr-auth-provider', 'email').dispatchEvent({
    type: 'click',
    preventDefault() {},
  });
  getStubNodeByAttribute(element, 'data-mpr-auth-provider', 'google').dispatchEvent({
    type: 'click',
    preventDefault() {},
  });

  assert.equal(
    element.getAttribute('data-mpr-auth-provider-selected'),
    'google',
    'google selection replaces the selected provider state',
  );
  assert.equal(
    element.getAttribute('data-mpr-auth-provider-email-expanded'),
    'false',
    'google selection collapses the email panel',
  );
  assert.equal(
    findStubNodesByAttribute(element, 'data-mpr-auth-provider-chooser', 'email-panel').length,
    0,
    'email panel is removed after choosing a non-email provider',
  );
  assert.deepEqual(
    element.__dispatchedEvents
      .filter(function keepProviderEvents(eventEntry) {
        return eventEntry.type === 'mpr-auth-provider:select';
      })
      .map(function providerId(eventEntry) {
        return eventEntry.detail.provider;
      }),
    ['email', 'google'],
    'provider selections dispatch DOM-scoped provider events',
  );
});

test('mpr-auth-provider-chooser reconciles selection when providers change', () => {
  resetEnvironment();
  loadLibrary();
  const { element } = createAuthProviderChooserHarness(['apple', 'google', 'email']);

  element.connectedCallback();
  getStubNodeByAttribute(element, 'data-mpr-auth-provider', 'email').dispatchEvent({
    type: 'click',
    preventDefault() {},
  });
  element.setAttribute('providers', JSON.stringify(['google']));

  assert.equal(
    element.getAttribute('data-mpr-auth-provider-selected'),
    null,
    'provider updates clear selections that are no longer available',
  );
  assert.equal(
    element.getAttribute('data-mpr-auth-provider-email-expanded'),
    'false',
    'provider updates collapse stale email state when email is removed',
  );
  assert.deepEqual(
    findStubNodesByAttribute(element, 'data-mpr-auth-provider').map(
      function providerId(button) {
        return button.getAttribute('data-mpr-auth-provider');
      },
    ),
    ['google'],
    'provider updates rerender only the new provider list',
  );
  assert.equal(
    findStubNodesByAttribute(element, 'data-mpr-auth-provider-chooser', 'email-panel').length,
    0,
    'provider updates remove stale email panels',
  );

  const retainedHarness = createAuthProviderChooserHarness(['apple', 'google', 'email']);
  retainedHarness.element.connectedCallback();
  getStubNodeByAttribute(retainedHarness.element, 'data-mpr-auth-provider', 'google')
    .dispatchEvent({
      type: 'click',
      preventDefault() {},
    });
  retainedHarness.element.setAttribute('providers', JSON.stringify(['google', 'email']));

  assert.equal(
    retainedHarness.element.getAttribute('data-mpr-auth-provider-selected'),
    'google',
    'provider updates preserve selections that are still available',
  );
});

test('mpr-auth-provider-chooser rejects missing, unknown, and duplicate providers', () => {
  resetEnvironment();
  loadLibrary();
  const missingProviders = createAuthProviderChooserHarness().element;

  missingProviders.connectedCallback();

  assert.equal(
    missingProviders.getAttribute('data-mpr-auth-provider-error'),
    'mpr-ui.auth_provider_chooser.providers_required',
    'missing providers fail loudly on the host',
  );

  const { element: unknownProvider } = createAuthProviderChooserHarness(['google', 'magic']);
  unknownProvider.connectedCallback();
  assert.equal(
    unknownProvider.getAttribute('data-mpr-auth-provider-error'),
    'mpr-ui.auth_provider_chooser.unsupported_provider',
    'unknown provider IDs are rejected',
  );

  const { element: duplicateProvider } = createAuthProviderChooserHarness(['apple', 'apple']);
  duplicateProvider.connectedCallback();
  assert.equal(
    duplicateProvider.getAttribute('data-mpr-auth-provider-error'),
    'mpr-ui.auth_provider_chooser.duplicate_provider',
    'duplicate provider IDs are rejected',
  );

  const { element: unsupportedVariant } = createAuthProviderChooserHarness(
    ['apple', 'google', 'email'],
    { variant: 'spread' },
  );
  unsupportedVariant.connectedCallback();
  assert.equal(
    unsupportedVariant.getAttribute('data-mpr-auth-provider-error'),
    'mpr-ui.auth_provider_chooser.unsupported_variant',
    'unsupported variants fail loudly on the host',
  );
});

test('B059: mpr-login-button renders the official Google button with a nonce', async () => {
  resetEnvironment();
  const googleStub = {
    accounts: {
      id: {
        renderButton() {},
        initialize() {},
        prompt() {},
      },
    },
  };
  global.google = googleStub;
  loadLibrary();
  const { element, buttonHost, renderCalls } = createLoginButtonHarness(googleStub);
  element.setAttribute('button-text', 'signin_with');
  setGoogleAuthConfig(element, {
    googleClientId: 'custom-site',
    googleLoginPath: '/auth/login',
    tenantId: 'tenant-login',
  });
  element.connectedCallback();
  await flushAsync();
  assert.equal(
    element.getAttribute('data-mpr-auth-providers'),
    'google',
    'enabled provider IDs are reflected on the host',
  );
  assert.equal(renderCalls.length, 1, 'Google renderButton is invoked during mount');
  const loginTrigger = getStubNodeByAttribute(
    buttonHost,
    'data-mpr-auth-action',
    'google',
  );
  assert.equal(loginTrigger.tagName, 'DIV', 'login button provides a GIS render host');
  assert.equal(
    renderCalls[0].config.text,
    'signin_with',
    'login button maps its label option to the GIS button text',
  );
  assert.equal(
    loginTrigger.getAttribute('data-test'),
    'auth-provider-google',
    'login button exposes a visible sign-in trigger',
  );
});

test('mpr-login-button rebinds auth endpoints when tauth-url changes after first render', async () => {
  resetEnvironment();
  const initAuthCalls = [];
  const fetchCalls = [];
  const exchangePayloads = [];
  const initializeCalls = [];
  global.location = { origin: 'http://fallback-origin.test' };
  const googleStub = {
    accounts: {
      id: {
        renderButton() {},
        initialize(config) {
          initializeCalls.push(config);
        },
        prompt() {},
      },
    },
  };
  global.google = googleStub;
  global.initAuthClient = function initAuthClient(config) {
    initAuthCalls.push(config);
    return Promise.resolve();
  };
  global.getCurrentUser = function getCurrentUser() {
    return Promise.resolve(null);
  };
  global.fetch = function fetch(url, init) {
    fetchCalls.push(String(url));
    const pathname = new URL(String(url), 'http://fallback-origin.test').pathname;
    if (pathname === '/auth/login') {
      exchangePayloads.push(JSON.parse(init.body));
      return Promise.resolve({
        ok: true,
        json: function json() {
          return Promise.resolve({ user_email: 'login@example.com' });
        },
      });
    }
    return Promise.resolve({
      ok: true,
      json: function json() {
        return Promise.resolve({ nonce: 'updated-login-nonce' });
      },
    });
  };

  loadLibrary();
  const { element, renderCalls } = createLoginButtonHarness(googleStub);
  setGoogleAuthConfig(element, {
    googleClientId: 'custom-site',
    googleLoginPath: '/auth/login',
    tauthUrl: '',
    tenantId: 'tenant-login',
  });
  element.connectedCallback();
  await flushAsync();
  await flushAsync();

  setGoogleAuthConfig(element, {
    googleClientId: 'custom-site',
    googleLoginPath: '/auth/login',
    tenantId: 'tenant-login',
  });
  await flushAsync();
  await flushAsync();

  const authController = element.__authController;
  const authOptions = authController && authController.state && authController.state.options;
  assert.ok(authOptions, 'auth controller options available after login button rerender');
  assert.equal(
    authOptions.tauthUrl,
    'http://localhost:8080',
    'login button auth controller adopts the updated TAuth origin',
  );
  assert.equal(
    initAuthCalls[initAuthCalls.length - 1] && initAuthCalls[initAuthCalls.length - 1].baseUrl,
    'http://localhost:8080',
    'login button restarts initAuthClient with the updated base URL',
  );
  assert.equal(initializeCalls.length, 1, 'unchanged Google config reuses its initialization');
  assert.equal(
    initializeCalls[0].nonce,
    'updated-login-nonce',
    'updated login button initializes GIS with the updated nonce',
  );
  const buttonOptions = renderCalls[renderCalls.length - 1].config;
  buttonOptions.click_listener();
  await initializeCalls[0].callback({ credential: 'updated-login-token', state: buttonOptions.state });
  assert.deepEqual(
    fetchCalls,
    [
      '/auth/nonce',
      'http://localhost:8080/auth/nonce',
      'http://localhost:8080/auth/login',
    ],
    'login button credential exchange requests switch to the updated TAuth origin',
  );
  assert.deepEqual(
    exchangePayloads,
    [{ google_id_token: 'updated-login-token', nonce_token: 'updated-login-nonce' }],
    'login button pairs the updated nonce with the credential exchange',
  );
});

test('mpr-login-button keeps receiving auth callbacks after tauth-url rebinding when TAuth retains the original callbacks', async () => {
  resetEnvironment();
  const authenticatedProfile = {
    display: 'Katherine Johnson',
    given_name: 'Katherine',
    avatar_url: 'https://cdn.example.com/katherine.png',
    user_email: 'katherine@example.com',
  };
  let retainedCallbacks = null;
  global.location = { origin: 'http://fallback-origin.test' };
  const googleStub = {
    accounts: {
      id: {
        renderButton() {},
        initialize() {},
        prompt() {},
      },
    },
  };
  global.google = googleStub;
  global.initAuthClient = function initAuthClient(config) {
    if (!retainedCallbacks) {
      retainedCallbacks = config;
    }
    return Promise.resolve();
  };
  global.getCurrentUser = function getCurrentUser() {
    return Promise.resolve(null);
  };
  global.fetch = function fetch() {
    return Promise.resolve({
      ok: true,
      json: function json() {
        return Promise.resolve({ nonce: 'updated-login-nonce' });
      },
    });
  };

  loadLibrary();
  const { element } = createLoginButtonHarness(googleStub);
  setGoogleAuthConfig(element, {
    googleClientId: 'custom-site',
    googleLoginPath: '/auth/login',
    tauthUrl: '',
    tenantId: 'tenant-login',
  });
  element.connectedCallback();
  await flushAsync();
  await flushAsync();

  assert.ok(retainedCallbacks, 'initial login button auth callbacks registered');

  setGoogleAuthConfig(element, {
    googleClientId: 'custom-site',
    googleLoginPath: '/auth/login',
    tenantId: 'tenant-login',
  });
  await flushAsync();
  await flushAsync();

  retainedCallbacks.onAuthenticated(authenticatedProfile);
  await flushAsync();

  const authController = element.__authController;
  assert.ok(authController, 'login button auth controller initialized');
  assert.deepEqual(
    authController.state.profile,
    authenticatedProfile,
    'existing TAuth callbacks still authenticate the login button after tauth-url rebinding',
  );
  const authenticatedEvents = element.__dispatchedEvents.filter(
    (eventEntry) => eventEntry.type === 'mpr-ui:auth:authenticated',
  );
  assert.equal(
    authenticatedEvents.length,
    1,
    'login button emits an authenticated event when the retained callback reports authentication',
  );
});

test('mpr-login-button reports an invalid canonical auth config', async () => {
  resetEnvironment();
  const googleStub = {
    accounts: {
      id: {
        renderButton() {},
        initialize() {},
        prompt() {},
      },
    },
  };
  global.google = googleStub;
  loadLibrary();
  const { element, renderCalls } = createLoginButtonHarness(googleStub);
  setGoogleAuthConfig(element, {
    googleClientId: 'custom-site',
    googleLoginPath: '/auth/login',
    tenantId: '',
  });
  element.connectedCallback();
  await flushAsync();
  assert.equal(renderCalls.length, 0, 'Google button should not render');
  assert.equal(
    element.getAttribute('data-mpr-auth-error'),
    'mpr-ui.auth.config_value_required',
    'invalid auth config is captured in the stable error attribute',
  );
  const lastEvent = element.__dispatchedEvents[element.__dispatchedEvents.length - 1];
  assert.equal(lastEvent.type, 'mpr-login:error');
  assert.equal(lastEvent.detail.code, 'mpr-ui.auth.config_value_required');
});

test('mpr-login-button rejects tenant changes after first render', async () => {
  resetEnvironment();
  const googleStub = {
    accounts: {
      id: {
        renderButton() {},
        initialize() {},
        prompt() {},
      },
    },
  };
  global.google = googleStub;
  global.location = { origin: 'http://fallback-origin.test' };
  global.initAuthClient = function initAuthClient() {
    return Promise.resolve();
  };
  global.getCurrentUser = function getCurrentUser() {
    return Promise.resolve(null);
  };
  global.fetch = function fetch() {
    return Promise.resolve({
      ok: true,
      json: function json() {
        return Promise.resolve({ nonce: 'tenant-lock-nonce' });
      },
    });
  };

  loadLibrary();
  const { element } = createLoginButtonHarness(googleStub);
  setGoogleAuthConfig(element, {
    googleClientId: 'custom-site',
    googleLoginPath: '/auth/login',
    tenantId: 'tenant-login',
  });
  element.connectedCallback();
  await flushAsync();
  await flushAsync();

  assert.throws(
    function rejectTenantMutation() {
      setGoogleAuthConfig(element, {
        googleClientId: 'custom-site',
        googleLoginPath: '/auth/login',
        tenantId: 'tenant-next',
      });
    },
    function verifyTenantMutationError(error) {
      assert.equal(error.code, 'mpr-ui.auth.tenant_id_change_unsupported');
      assert.match(error.message, /tenant-login/);
      assert.match(error.message, /tenant-next/);
      return true;
    },
  );

  const authController = element.__authController;
  assert.ok(authController, 'login button auth controller remains attached');
  assert.equal(
    authController.state.options.tenantId,
    'tenant-login',
    'login button auth controller keeps the original tenant after rejecting the change',
  );
});

test('B059 and B064: mpr-login-button initializes GSI without locking other provider actions', async () => {
  resetEnvironment();
  const callOrder = [];
  let initializeCallCount = 0;
  let renderedButtonConfig = null;
  const googleStub = {
    accounts: {
      id: {
        renderButton() {},
        initialize() {},
        prompt() {},
      },
    },
  };
  global.google = googleStub;
  loadLibrary();
  const { element, buttonHost } = createLoginButtonHarness(googleStub);
  googleStub.accounts.id.initialize = function initialize() {
    initializeCallCount += 1;
    callOrder.push('initialize');
  };
  googleStub.accounts.id.renderButton = function renderButton(_target, config) {
    callOrder.push('renderButton');
    renderedButtonConfig = config;
  };
  setGoogleAuthConfig(element, {
    googleClientId: 'race-condition-test-site',
    googleLoginPath: '/auth/login',
    tenantId: 'tenant-race',
  });
  element.connectedCallback();
  await flushAsync();
  assert.deepEqual(
    callOrder,
    ['initialize', 'renderButton'],
    'login button initializes GSI before rendering the button',
  );

  const loginTrigger = getStubNodeByAttribute(
    buttonHost,
    'data-mpr-auth-action',
    'google',
  );
  assert.equal(loginTrigger.tagName, 'DIV', 'login button gives GSI a dedicated render host');
  renderedButtonConfig.click_listener();

  const initializeIndex = callOrder.indexOf('initialize');
  assert.ok(
    initializeIndex !== -1,
    'GSI initialize is called before the button becomes interactive',
  );
  assert.equal(
    initializeCallCount,
    1,
    'GSI initialize runs once for the rendered button',
  );
  assert.equal(callOrder.includes('renderButton'), true, 'sign-in uses the rendered GIS button');
  assert.equal(
    getStubNodeByAttribute(
      buttonHost,
      'data-mpr-auth-actions',
      'root',
    ).getAttribute('data-mpr-auth-action-status'),
    'ready',
    'Google click waits for a credential before it starts the authentication state',
  );
});

test('F008: canonical auth options support Google-only, Apple-only, and combined providers', () => {
  resetEnvironment();
  const library = loadLibrary();
  const providerCases = [
    {
      label: 'Google-only',
      config: createGoogleAuthConfig(),
      expectedProviders: { google: true, apple: false },
    },
    {
      label: 'Apple-only',
      config: createAppleAuthConfig(),
      expectedProviders: { google: false, apple: true },
    },
    {
      label: 'combined',
      config: createBothAuthConfig(),
      expectedProviders: { google: true, apple: true },
    },
  ];

  providerCases.forEach((providerCase) => {
    const options = library.createAuthOptions(providerCase.config);
    assert.equal(
      options.providers.google.enabled,
      providerCase.expectedProviders.google,
      `${providerCase.label}: Google provider state is explicit`,
    );
    assert.equal(
      options.providers.apple.enabled,
      providerCase.expectedProviders.apple,
      `${providerCase.label}: Apple provider state is explicit`,
    );
    assert.equal(Object.isFrozen(options), true, `${providerCase.label}: options are immutable`);
  });

  assert.throws(
    () => library.createAuthOptions({
      ...createAppleAuthConfig(),
      legacyClientId: 'obsolete',
    }),
    (error) => error.code === 'mpr-ui.auth.config_unknown_key',
    'unknown flat auth keys are rejected',
  );
  assert.throws(
    () => library.createAuthOptions(createAppleAuthConfig({
      appleReturnTo: 'https://attacker.example/return',
    })),
    (error) => error.code === 'mpr-ui.auth.config_value_invalid',
    'cross-origin return targets are rejected',
  );
  assert.throws(
    () => library.createAuthOptions(createAppleAuthConfig({
      appleStartPath: '/\\attacker.example/start',
    })),
    (error) => error.code === 'mpr-ui.auth.config_value_invalid',
    'backslash authority escapes are rejected before Apple navigation',
  );
  assert.throws(
    () => library.createAuthOptions(createAppleAuthConfig({
      appleReturnTo: '/\t/attacker.example/return',
    })),
    (error) => error.code === 'mpr-ui.auth.config_value_invalid',
    'URL control-character authority escapes are rejected before return target construction',
  );
  assert.throws(
    () => library.createAuthOptions(createAppleAuthConfig({
      appleLabel: 'Apple login',
    })),
    (error) => error.code === 'mpr-ui.auth.config_value_invalid',
    'unapproved Apple button titles are rejected',
  );
  assert.throws(
    () => library.createAuthOptions(createAppleAuthConfig({
      tauthUrl: 'not-an-origin',
    })),
    (error) => error.code === 'mpr-ui.auth.config_value_invalid',
    'malformed TAuth origins are rejected',
  );
  assert.throws(
    () => library.createAuthOptions(createGoogleAuthConfig({
      googleClientId: '',
    })),
    (error) => error.code === 'mpr-ui.auth.config_value_required',
    'enabled Google requires a client ID',
  );
  assert.throws(
    () => library.createAuthOptions({
      ...createAppleAuthConfig(),
      providers: {
        google: { enabled: false },
        apple: { enabled: false },
        password: { enabled: false },
      },
    }),
    (error) => error.code === 'mpr-ui.auth.enabled_provider_required',
    'at least one explicit provider is required',
  );
});

test('F008: provider-aware login controls render only enabled providers', () => {
  const providerCases = [
    {
      label: 'Google-only',
      config: createGoogleAuthConfig(),
      expectedProviders: ['google'],
    },
    {
      label: 'Apple-only',
      config: createAppleAuthConfig(),
      expectedProviders: ['apple'],
    },
    {
      label: 'combined',
      config: createBothAuthConfig(),
      expectedProviders: ['google', 'apple'],
    },
  ];

  providerCases.forEach((providerCase) => {
    resetEnvironment();
    global.location = {
      origin: 'https://app.example.test',
      href: 'https://app.example.test/',
      assign() {},
    };
    const googleStub = {
      accounts: {
        id: {
          renderButton() {},
          initialize() {},
          prompt() {},
        },
      },
    };
    global.google = googleStub;
    loadLibrary();
    const { element, buttonHost } = createLoginButtonHarness(googleStub);
    element.setAttribute('auth-config', JSON.stringify(providerCase.config));
    element.connectedCallback();

    const providerButtons = findStubNodesByAttribute(
      buttonHost,
      'data-mpr-auth-action',
    );
    assert.deepEqual(
      providerButtons.map((buttonElement) =>
        buttonElement.getAttribute('data-mpr-auth-action')),
      providerCase.expectedProviders,
      `${providerCase.label}: only enabled provider actions render`,
    );
    providerButtons.forEach((buttonElement) => {
      if (buttonElement.getAttribute('data-mpr-auth-action') === 'google') {
        assert.equal(
          buttonElement.tagName,
          'DIV',
          `${providerCase.label}: Google receives a dedicated GIS render host`,
        );
        return;
      }
      assert.ok(
        buttonElement.getAttribute('aria-label'),
        `${providerCase.label}: each provider action has an accessible label`,
      );
    });
  });
});

test('Apple sign-in embeds the Apple-provided artwork without a network request', () => {
  resetEnvironment();
  loadLibrary();
  const { element, buttonHost } = createLoginButtonHarness({ accounts: { id: {} } });
  element.setAttribute('auth-config', JSON.stringify(createAppleAuthConfig()));
  element.connectedCallback();

  const action = getStubNodeByAttribute(buttonHost, 'data-mpr-auth-action', 'apple');
  const mark = getStubNodeByAttribute(action, 'data-mpr-auth-provider-mark', 'apple');
  const match = mark.innerHTML.match(/data:image\/png;base64,([A-Za-z0-9+/=]+)/);
  assert.ok(match, 'Apple action renders an embedded PNG');
  const artwork = Buffer.from(match[1], 'base64');
  assert.equal(createHash('sha256').update(artwork).digest('hex'), '3d185e8f74b4d47361ec7b072f79065589937d9331be265ae4e5adc52a894cdd');
  assert.equal(mark.getAttribute('aria-hidden'), 'true');
  assert.equal(action.getAttribute('aria-label'), 'Sign in with Apple');
});

test('F016: compact Google and Apple actions embed the provider artwork', () => {
  resetEnvironment();
  loadLibrary();
  const { element, buttonHost } = createLoginButtonHarness({ accounts: { id: {} } });
  const config = createAppleAuthConfig();
  config.providers.google = { enabled: true, startPath: '/auth/google/start', returnTo: '/app' };
  element.setAttribute('auth-config', JSON.stringify(config));
  element.setAttribute('variant', 'icon-row');
  element.connectedCallback();
  for (const [provider, digest] of Object.entries({
    google: 'f59c30836a255f81bb2ebe201f1f73dbc5261dc63cf854adc068a65264a7ee5e',
    apple: 'a66d1973508ed37be676c7446411ed14eb0ebefe6f89465fe13c5b8638f31b0e',
  })) {
    const mark = getStubNodeByAttribute(buttonHost, 'data-mpr-auth-provider-mark', provider);
    const png = mark.innerHTML.match(/data:image\/png;base64,([A-Za-z0-9+/=]+)/);
    assert.ok(png, provider);
    assert.equal(createHash('sha256').update(Buffer.from(png[1], 'base64')).digest('hex'), digest);
    assert.equal(mark.getAttribute('aria-hidden'), 'true');
  }
});

test('literal Apple return targets accept only same-origin app paths with ordinary queries', () => {
  resetEnvironment();
  const library = loadLibrary();
  const returnTo = '/app/?billing_plan=pro&label=Apple%2bSign%20In+Plan';
  const configured = library.createAuthOptions(createAppleAuthConfig({ appleReturnTo: returnTo }));
  assert.equal(configured.providers.apple.returnTo, returnTo);

  for (const invalidTarget of [
    '//external.invalid/app?billing_plan=pro',
    '/app/?billing_plan=pro#receipt',
    '/app/?billing_plan=pro\n',
    '/app/?%63ode=fixture',
    '/app/?billing_plan=pro&state=fixture',
    '/app/?return_to=%2Fother',
  ]) {
    assert.throws(
      () => library.createAuthOptions(createAppleAuthConfig({ appleReturnTo: invalidTarget })),
      { code: 'mpr-ui.auth.config_value_invalid' },
      JSON.stringify(invalidTarget),
    );
  }
  for (const endpoint of [
    { appleStartPath: '/auth/apple/start?mode=demo' },
    { sessionPath: '/auth/session?mode=demo' },
  ]) {
    assert.throws(
      () => library.createAuthOptions(createAppleAuthConfig(endpoint)),
      { code: 'mpr-ui.auth.config_value_invalid' },
    );
  }
});

test('F016: Google redirect owns a single pending attempt and clears its restore hint on failure', async () => {
  resetEnvironment();
  const navigationCalls = [];
  global.location = {
    origin: 'https://app.example.test',
    href: 'https://app.example.test/?plan=agency&state=redacted&code=redacted&credential=bad' +
      '&%53TATE=bad&code_verifier=bad&auth=password&%73ignature=bad&plan=pro&SIGNed_Request=bad#fragment',
    assign(url) {
      navigationCalls.push(url);
      throw new Error('Navigation failed');
    },
  };
  const storage = installStorageStub();
  const library = loadLibrary();
  const config = createAppleAuthConfig();
  config.providers.google = { enabled: true, startPath: '/auth/google/start', returnTo: 'current-url' };
  const host = attachHostApi(new global.HTMLElement(), new Map());
  const controller = library.createAuthHeader(host, config);
  host.__authController = controller;
  await flushAsync();

  const hint = 'tauth.restore.v1:https%3A%2F%2Fauth.example.test:tenant-test';
  const prepared = library.testing.prepareRedirectProvider(host, 'google');
  assert.equal(prepared.provider, 'google');
  assert.equal(new URL(prepared.url).searchParams.get('return_to'), 'https://app.example.test/?plan=agency&auth=password&plan=pro');
  assert.deepEqual(navigationCalls, []);
  assert.equal(storage.getItem(hint), null);
  const attempt = library.testing.navigateRedirectProvider(host, 'google');
  assert.equal(storage.getItem(hint), '1');
  assert.equal(controller.state.status, 'authenticating');
  assert.equal(library.testing.navigateRedirectProvider(host, 'google'), attempt);
  await assert.rejects(attempt, /Navigation failed/);
  assert.deepEqual(navigationCalls, [prepared.url]);
  assert.equal(storage.getItem(hint), null);
  assert.equal(controller.state.status, 'unauthenticated');
  storage.setItem(hint, '1');
  await assert.rejects(controller.startRedirectProvider('google'), /Navigation failed/);
  assert.equal(storage.getItem(hint), '1', 'a previous session hint survives a failed redirect');
  storage.clear();
  await assert.rejects(controller.prepareGoogleNonce(), { code: 'mpr-ui.auth.provider_disabled' });
  controller.updateOptions(createBothAuthConfig());
  assert.throws(() => library.testing.prepareRedirectProvider(host, 'google'), {
    code: 'mpr-ui.auth.provider_disabled',
  });
  controller.destroy();
});

test('F016: restoring a page invalidates unstarted redirects and disconnect releases pending listeners', async () => {
  resetEnvironment();
  loadLibrary();
  const storage = installStorageStub();
  const assignments = [];
  global.window = createWindowEventTargetStub();
  global.location = { origin: 'https://app.example.test', assign: (url) => assignments.push(url) };
  const { element, buttonHost } = createLoginButtonHarness({ accounts: { id: {} } });
  const config = createAppleAuthConfig();
  config.providers.password = { enabled: true, navigateTo: '/app/?auth=password' };
  element.setAttribute('auth-config', JSON.stringify(config));
  element.connectedCallback();
  await flushAsync();
  const apple = getStubNodeByAttribute(buttonHost, 'data-mpr-auth-action', 'apple');
  apple.dispatchEvent({ type: 'click' });
  global.window.dispatchEvent({ type: 'pageshow', persisted: true });
  await flushAsync();
  assert.deepEqual(assignments, []);
  assert.equal(storage.getItem('tauth.restore.v1:https%3A%2F%2Fauth.example.test:tenant-test'), null);
  assert.equal(apple.disabled, false);
  assert.equal(element.getAttribute('data-mpr-auth-error'), null);
  const email = getStubNodeByAttribute(buttonHost, 'data-mpr-auth-action', 'email');
  email.dispatchEvent({ type: 'click' });
  assert.deepEqual(assignments, ['https://app.example.test/app/?auth=password']);
  element.disconnectedCallback();
  assert.equal(global.window.dispatchEvent({ type: 'pageshow', persisted: true }), false);
});

test('F016: a new redirect can replace one that left the page open', async () => {
  resetEnvironment();
  const assignments = [];
  global.location = { origin: 'https://app.example.test', assign: (url) => assignments.push(new URL(url).pathname) };
  installStorageStub();
  const library = loadLibrary();
  const config = createAppleAuthConfig({ appleReturnTo: '/app/' });
  config.providers.google = { enabled: true, startPath: '/auth/google/start', returnTo: '/app/' };
  const controller = library.createAuthHeader(attachHostApi(new global.HTMLElement(), new Map()), config);
  await flushAsync();
  assert.equal((await controller.startRedirectProvider('google')).provider, 'google');
  assert.equal((await controller.startRedirectProvider('apple')).provider, 'apple');
  assert.deepEqual(assignments, ['/auth/google/start', '/auth/apple/start']);
  controller.destroy();
});

test('F016: an aborted sign-in navigation makes the buttons available again', async () => {
  for (const { provider, abortsDuringAssign, hint } of [
    { provider: 'apple', abortsDuringAssign: false, hint: '1' },
    { provider: 'apple', abortsDuringAssign: true, hint: null },
    { provider: 'email', abortsDuringAssign: false, hint: null },
  ]) {
    const name = provider + (abortsDuringAssign ? ' during assign' : ' after assign');
    resetEnvironment();
    loadLibrary();
    const storage = installStorageStub();
    const navigations = [];
    global.window = createWindowEventTargetStub();
    global.navigation = createWindowEventTargetStub();
    global.location = {
      origin: 'https://app.example.test',
      assign() {
        const navigation = new AbortController();
        navigations.at(-1)?.abort();
        navigations.push(navigation);
        global.navigation.dispatchEvent({ type: 'navigate', signal: navigation.signal });
        if (abortsDuringAssign) navigation.abort();
      },
    };
    try {
      const { element, buttonHost } = createLoginButtonHarness({ accounts: { id: {} } });
      const config = createAppleAuthConfig({ appleReturnTo: '/app/' });
      config.providers.password = { enabled: true, navigateTo: '/app/?auth=password' };
      element.setAttribute('auth-config', JSON.stringify(config));
      element.connectedCallback();
      await flushAsync();
      const button = getStubNodeByAttribute(buttonHost, 'data-mpr-auth-action', provider);
      button.dispatchEvent({ type: 'click' });
      await flushAsync();
      if (!abortsDuringAssign) {
        assert.equal(button.disabled, true, name);
        navigations[0].abort();
      }
      assert.equal(button.disabled, false, name);
      assert.equal(element.getAttribute('data-mpr-auth-status'), 'unauthenticated', name);
      assert.equal(storage.getItem('tauth.restore.v1:https%3A%2F%2Fauth.example.test:tenant-test'), hint, name);
      assert.equal(global.navigation.dispatchEvent({ type: 'navigate' }), false, name);
      element.disconnectedCallback();
    } finally {
      delete global.navigation;
    }
  }
});

test('F016: a late session response leaves a pending redirect unchanged', async () => {
  const hint = 'tauth.restore.v1:https%3A%2F%2Fauth.example.test:tenant-test';
  for (const status of [204, 401, 503]) {
    resetEnvironment();
    global.location = { origin: 'https://app.example.test', assign() {} };
    const storage = installStorageStub({ [hint]: '1' });
    let respond;
    global.fetch = () => new Promise((resolve) => { respond = resolve; });
    const library = loadLibrary();
    const host = attachHostApi(new global.HTMLElement(), new Map());
    const controller = library.createAuthHeader(host, createAppleAuthConfig({ appleReturnTo: '/app/' }));
    await flushAsync();
    await controller.startAppleSignIn();
    respond({ status, ok: status === 204 });
    await flushAsync();
    assert.equal(storage.getItem(hint), '1', String(status));
    assert.equal(controller.state.status, 'authenticating', String(status));
    assert.equal(host.__dispatchedEvents.some((event) => event.type === 'mpr-ui:auth:error'), false, String(status));
    controller.destroy();
    delete global.fetch;
  }
});

test('F016: a TAuth client callback without a session keeps a pending redirect', async () => {
  resetEnvironment();
  global.location = { origin: 'https://app.example.test', assign() {} };
  installStorageStub();
  let client;
  global.initAuthClient = (config) => {
    client = config;
    return new Promise(() => {});
  };
  const library = loadLibrary();
  const controller = library.createAuthHeader(
    attachHostApi(new global.HTMLElement(), new Map()),
    createAppleAuthConfig({ appleReturnTo: '/app/' }),
  );
  await flushAsync();
  await controller.startAppleSignIn();
  client.onUnauthenticated();
  assert.equal(controller.state.status, 'authenticating');
  controller.destroy();
});

test('F016: a Google nonce response leaves a pending Apple redirect disabled', async () => {
  resetEnvironment();
  global.location = { origin: 'https://app.example.test', assign() {} };
  installStorageStub();
  let resolveNonce;
  global.requestNonce = () => new Promise((resolve) => { resolveNonce = resolve; });
  global.google = { accounts: { id: { initialize() {}, renderButton() {} } } };
  loadLibrary();
  const { element, buttonHost, renderCalls } = createLoginButtonHarness(global.google);
  element.setAttribute('auth-config', JSON.stringify(createBothAuthConfig({ appleReturnTo: '/app/' })));
  element.connectedCallback();
  await flushAsync();
  const apple = getStubNodeByAttribute(buttonHost, 'data-mpr-auth-action', 'apple');
  apple.dispatchEvent({ type: 'click' });
  await flushAsync();
  resolveNonce('nonce');
  await flushAsync();
  assert.equal(renderCalls.length, 1);
  assert.equal(apple.disabled, true);
  element.disconnectedCallback();
});

test('F016: a new provider attempt clears the previous login error', async () => {
  resetEnvironment();
  let failure = new Error('Navigation failed');
  global.location = {
    origin: 'https://app.example.test',
    assign() {
      if (failure) throw failure;
    },
  };
  installStorageStub();
  loadLibrary();
  const { element, buttonHost } = createLoginButtonHarness({ accounts: { id: {} } });
  element.setAttribute('auth-config', JSON.stringify(createAppleAuthConfig({ appleReturnTo: '/app/' })));
  element.connectedCallback();
  await flushAsync();
  const apple = getStubNodeByAttribute(buttonHost, 'data-mpr-auth-action', 'apple');
  apple.dispatchEvent({ type: 'click' });
  await flushAsync();
  assert.equal(element.getAttribute('data-mpr-auth-error'), 'mpr-ui.auth.provider_attempt_failed');
  failure = null;
  apple.dispatchEvent({ type: 'click' });
  assert.equal(element.getAttribute('data-mpr-auth-error'), null);
  element.disconnectedCallback();
});

test('F016: an icon-only Google redirect names its provider', () => {
  const config = createAppleAuthConfig();
  config.providers.google = { enabled: true, startPath: '/auth/google/start', returnTo: '/app/' };
  for (const { attributes, label } of [
    { attributes: { variant: 'icon-row' }, label: 'Sign in with Google' },
    { attributes: { 'button-shape': 'square' }, label: 'Sign in with Google' },
    { attributes: { 'button-shape': 'circle' }, label: 'Sign in with Google' },
    { attributes: {}, label: 'Sign in' },
  ]) {
    resetEnvironment();
    loadLibrary();
    const { element, buttonHost } = createLoginButtonHarness({ accounts: { id: {} } });
    for (const [name, value] of Object.entries({ 'button-text': 'signin', ...attributes })) {
      element.setAttribute(name, value);
    }
    element.setAttribute('auth-config', JSON.stringify(config));
    element.connectedCallback();
    const google = getStubNodeByAttribute(buttonHost, 'data-mpr-auth-action', 'google');
    assert.equal(google.getAttribute('aria-label'), label, JSON.stringify(attributes));
    element.disconnectedCallback();
  }
});

test('F008: Apple provider action is inspectable and navigation is explicit', async () => {
  resetEnvironment();
  const navigationCalls = [];
  global.location = {
    origin: 'https://app.example.test',
    href:
      'https://app.example.test/workspace?view=cards&code=secret-code&state=secret-state&return_to=stale#callback',
    assign(url) {
      navigationCalls.push(url);
    },
  };
  const storage = installStorageStub();
  const library = loadLibrary();
  const hostElement = attachHostApi(new global.HTMLElement(), new Map());
  const authController = library.createAuthHeader(
    hostElement,
    createAppleAuthConfig({ tenantId: 'tenant-apple' }),
  );
  hostElement.__authController = authController;
  await flushAsync();

  const providerAction = library.testing.prepareRedirectProvider(
    hostElement,
    'apple',
  );
  const providerUrl = new URL(providerAction.url);
  const returnUrl = new URL(providerUrl.searchParams.get('return_to'));
  assert.equal(providerUrl.origin, 'https://auth.example.test');
  assert.equal(providerUrl.pathname, '/auth/apple/start');
  assert.equal(providerUrl.searchParams.get('tenant_id'), 'tenant-apple');
  assert.equal(returnUrl.origin, 'https://app.example.test');
  assert.equal(returnUrl.pathname, '/workspace');
  assert.equal(returnUrl.searchParams.get('view'), 'cards');
  assert.equal(returnUrl.searchParams.has('code'), false);
  assert.equal(returnUrl.searchParams.has('state'), false);
  assert.equal(returnUrl.searchParams.has('return_to'), false);
  assert.equal(returnUrl.hash, '');
  assert.deepEqual(navigationCalls, [], 'inspection does not navigate');

  const restoreHintKey =
    'tauth.restore.v1:https%3A%2F%2Fauth.example.test:tenant-apple';
  const navigationPromise = library.testing.navigateRedirectProvider(
    hostElement,
    'apple',
  );
  assert.equal(
    storage.getItem(restoreHintKey),
    '1',
    'redirect intent records the passive session restore hint before navigation',
  );
  assert.equal(authController.state.status, 'authenticating');
  await navigationPromise;
  assert.deepEqual(navigationCalls, [providerAction.url]);
});

test('F008: obsolete Apple redirect intent is canceled before navigation', async () => {
  resetEnvironment();
  const navigationCalls = [];
  global.location = {
    origin: 'https://app.example.test',
    href: 'https://app.example.test/',
    assign(url) {
      navigationCalls.push(url);
    },
  };
  const storage = installStorageStub();
  const library = loadLibrary();
  const hostElement = attachHostApi(new global.HTMLElement(), new Map());
  const authController = library.createAuthHeader(
    hostElement,
    createAppleAuthConfig({ tenantId: 'tenant-apple' }),
  );
  await flushAsync();

  const redirectPromise = authController.startAppleSignIn();
  authController.updateOptions(
    createAppleAuthConfig({
      tauthUrl: 'https://next-auth.example.test',
      tenantId: 'tenant-apple',
    }),
  );

  await assert.rejects(
    redirectPromise,
    (error) => error.code === 'mpr-ui.auth.redirect_lifecycle_changed',
  );
  assert.deepEqual(navigationCalls, []);
  assert.equal(
    storage.getItem(
      'tauth.restore.v1:https%3A%2F%2Fauth.example.test:tenant-apple',
    ),
    null,
    'canceled redirect intent removes the obsolete restore hint',
  );
});

test('F008: destroying an auth controller cancels its pending Apple redirect', async () => {
  resetEnvironment();
  const navigationCalls = [];
  global.location = {
    origin: 'https://app.example.test',
    href: 'https://app.example.test/',
    assign(url) {
      navigationCalls.push(url);
    },
  };
  const storage = installStorageStub();
  const library = loadLibrary();
  const hostElement = attachHostApi(new global.HTMLElement(), new Map());
  const authController = library.createAuthHeader(
    hostElement,
    createAppleAuthConfig({ tenantId: 'tenant-apple' }),
  );
  await flushAsync();

  const redirectPromise = authController.startAppleSignIn();
  authController.destroy();

  await assert.rejects(
    redirectPromise,
    (error) => error.code === 'mpr-ui.auth.redirect_lifecycle_changed',
  );
  assert.deepEqual(navigationCalls, []);
  assert.equal(
    storage.getItem(
      'tauth.restore.v1:https%3A%2F%2Fauth.example.test:tenant-apple',
    ),
    null,
    'destroyed redirect intent removes its restore hint',
  );
});

test('F008: auth diagnostics bind explicitly and expose only safe profile fields', async () => {
  resetEnvironment();
  global.location = {
    origin: 'https://app.example.test',
    href: 'https://app.example.test/',
    assign() {},
  };
  installStorageStub();
  const library = loadLibrary();
  const authHost = attachHostApi(new global.HTMLElement(), new Map());
  const authController = library.createAuthHeader(
    authHost,
    createAppleAuthConfig(),
  );
  authHost.__authController = authController;
  global.document.querySelector = function querySelector(selector) {
    if (selector === '[') {
      throw new Error('invalid selector');
    }
    return selector === '#auth-surface' ? authHost : null;
  };

  const DiagnosticsElement = global.customElements.get('mpr-auth-diagnostics');
  const diagnosticsElement = attachHostApi(new DiagnosticsElement(), new Map());
  diagnosticsElement.setAttribute('auth-target', '#auth-surface');
  diagnosticsElement.connectedCallback();
  await flushAsync();

  library.testing.authenticate(authHost, {
    user_id: 'user-123',
    user_email: 'ada@example.com',
    display: 'Ada Lovelace',
    access_token: 'must-not-render',
  });
  await flushAsync();

  assert.equal(
    diagnosticsElement.getAttribute('data-mpr-auth-diagnostics-status'),
    'authenticated',
  );
  assert.match(diagnosticsElement.innerHTML, /Ada Lovelace/);
  assert.doesNotMatch(diagnosticsElement.innerHTML, /must-not-render/);

  const unboundDiagnosticsElement = attachHostApi(
    new DiagnosticsElement(),
    new Map(),
  );
  unboundDiagnosticsElement.connectedCallback();
  assert.equal(
    unboundDiagnosticsElement.getAttribute('data-mpr-auth-diagnostics-error'),
    'mpr-ui.auth_diagnostics.target_required',
    'diagnostics do not discover an auth controller implicitly',
  );

  const invalidDiagnosticsElement = attachHostApi(
    new DiagnosticsElement(),
    new Map(),
  );
  invalidDiagnosticsElement.setAttribute('auth-target', '[');
  invalidDiagnosticsElement.connectedCallback();
  assert.equal(
    invalidDiagnosticsElement.getAttribute('data-mpr-auth-diagnostics-error'),
    'mpr-ui.auth_diagnostics.target_invalid',
    'invalid selectors use the diagnostics error contract',
  );
  assert.equal(
    invalidDiagnosticsElement.__dispatchedEvents.some(
      (event) => event.type === 'mpr-auth-diagnostics:error' &&
        event.detail.code === 'mpr-ui.auth_diagnostics.target_invalid',
    ),
    true,
    'invalid selectors emit the diagnostics error event',
  );
});

test('mpr-settings toggles open state and dispatches events', () => {
  resetEnvironment();
  loadLibrary();
  const { element, button, label, panel } = createSettingsElementHarness();
  element.setAttribute('label', 'Quick Settings');
  element.setAttribute('open', '');
  element.connectedCallback();
  assert.equal(label.textContent, 'Quick Settings');
  assert.equal(
    element.getAttribute('data-mpr-settings-open'),
    'true',
    'open attribute applied on initial render',
  );
  assert.strictEqual(
    panel.getAttribute && panel.getAttribute('hidden'),
    null,
    'panel visible when open attribute present',
  );
  assert.equal(
    element.getAttribute('data-mpr-settings-open'),
    'true',
    'data attribute matches declarative open state',
  );
  element.removeAttribute('open');
  assert.equal(
    element.getAttribute('data-mpr-settings-open'),
    'false',
    'removing the open attribute closes the launcher',
  );
  assert.equal(
    panel.getAttribute && panel.getAttribute('hidden'),
    'hidden',
    'panel hidden after attribute removal',
  );
  element.setAttribute('open', '');
  assert.equal(
    element.getAttribute('data-mpr-settings-open'),
    'true',
    're-adding open attribute reopens the panel',
  );
  button.dispatchEvent({ type: 'click', preventDefault() {} });
  assert.equal(
    element.getAttribute('data-mpr-settings-open'),
    'false',
    'clicking toggles the launcher closed',
  );
  assert.equal(
    panel.getAttribute && panel.getAttribute('hidden'),
    'hidden',
    'panel hidden after toggle',
  );
  const lastEvent =
    element.__dispatchedEvents[element.__dispatchedEvents.length - 1];
  assert.equal(lastEvent.type, 'mpr-settings:toggle');
  assert.equal(lastEvent.detail && lastEvent.detail.open, false);
  element.setAttribute('open', 'false');
  assert.equal(
    element.getAttribute('data-mpr-settings-open'),
    'false',
    'open attribute closes the launcher',
  );
});

test('mpr-sites dispatches link click events with normalized details', () => {
  resetEnvironment();
  loadLibrary();
  const links = [
    { label: 'Docs', url: 'https://example.com/docs' },
    { label: 'Support', url: 'https://example.com/support' },
  ];
  const { element, anchors } = createSitesElementHarness(links);
  element.setAttribute('links', JSON.stringify(links));
  element.setAttribute('variant', 'grid');
  element.setAttribute('columns', '2');
  element.connectedCallback();
  assert.equal(
    element.getAttribute('data-mpr-sites-variant'),
    'grid',
    'variant reflected on host dataset',
  );
  assert.equal(
    element.getAttribute('data-mpr-sites-count'),
    String(links.length),
    'site count stored on host',
  );
  assert.ok(
    anchors[0],
    'first anchor stub is available for click simulation',
  );
  anchors[0].dispatchEvent({ type: 'click' });
  const lastEvent =
    element.__dispatchedEvents[element.__dispatchedEvents.length - 1];
  assert.equal(lastEvent.type, 'mpr-sites:link-click');
  assert.deepEqual(
    lastEvent.detail,
    {
      label: 'Docs',
      url: 'https://example.com/docs',
      target: '_blank',
      rel: 'noopener noreferrer',
      index: 0,
    },
    'link click detail exposes normalized catalog entry',
  );
});

test('MU-437: mpr-legal-document renders configurable terms and privacy documents', () => {
  resetEnvironment();
  loadLibrary();
  const { element } = createLegalDocumentElementHarness();
  element.setAttribute('type', 'terms');
  element.setAttribute('product-name', 'Fixture Scanner');
  element.setAttribute(
    'service-description',
    'Fixture Scanner retrieves product pages and exports verification data.',
  );
  element.setAttribute(
    'extra-sections',
    JSON.stringify([
      {
        id: 'source-sites',
        heading: 'Source Site Terms',
        paragraphs: ['Users must comply with source-site platform rules.'],
      },
    ]),
  );

  element.connectedCallback();

  assert.equal(
    element.getAttribute('data-mpr-legal-document-type'),
    'terms',
    'terms type reflected on host',
  );
  assert.match(element.innerHTML, /Terms of Service - Fixture Scanner/);
  assert.match(element.innerHTML, /Marco Polo Research Lab LLC/);
  assert.match(element.innerHTML, /\(650\) 265-1193/);
  assert.match(element.innerHTML, /Source Site Terms/);
  assert.match(element.innerHTML, /retrieves product pages/);

  element.setAttribute('type', 'privacy');

  assert.equal(
    element.getAttribute('data-mpr-legal-document-type'),
    'privacy',
    'privacy type reflected after attribute update',
  );
  assert.match(element.innerHTML, /Privacy Policy - Fixture Scanner/);
  assert.match(element.innerHTML, /Google OAuth and Google User Data/);
});

test('mpr-header navigation links always open in new window', () => {
  resetEnvironment();
  loadLibrary();
  const navLinks = [
    { label: 'Docs', href: 'https://github.com/example/docs' },
    { label: 'Support', href: 'https://github.com/example/support' },
  ];
  const harness = createHeaderElementHarness();
  const headerElement = harness.element;
  headerElement.setAttribute('brand-label', 'Test Brand');
  headerElement.setAttribute('brand-href', 'https://example.com');
  headerElement.setAttribute('nav-links', JSON.stringify(navLinks));
  headerElement.connectedCallback();
  assert.ok(
    harness.nav.innerHTML.indexOf('target="_blank"') !== -1,
    'navigation links have target="_blank"',
  );
  assert.ok(
    harness.nav.innerHTML.indexOf('rel="noopener noreferrer"') !== -1,
    'navigation links have rel="noopener noreferrer"',
  );
  assert.equal(
    harness.brandLink.getAttribute('target'),
    '_blank',
    'brand link has target="_blank"',
  );
  assert.equal(
    harness.brandLink.getAttribute('rel'),
    'noopener noreferrer',
    'brand link has rel="noopener noreferrer"',
  );
  navLinks.forEach((link) => {
    assert.ok(
      harness.nav.innerHTML.indexOf(link.label) !== -1,
      `navigation link label ${link.label} is rendered`,
    );
  });
});

test('mpr-header sticky attribute controls root sticky dataset', () => {
  resetEnvironment();
  loadLibrary();
  const harness = createHeaderElementHarness();
  const headerElement = harness.element;

  headerElement.setAttribute('sticky', 'false');
  headerElement.connectedCallback();

  assert.equal(
    headerElement.dataset.sticky,
    'false',
    'sticky attribute reflected into dataset',
  );
  assert.equal(
    harness.root.getAttribute && harness.root.getAttribute('data-mpr-sticky'),
    'false',
    'header root marked non-sticky when sticky="false"',
  );

  headerElement.setAttribute('sticky', 'true');

  assert.equal(
    headerElement.dataset.sticky,
    'true',
    'sticky dataset updated to true',
  );
  assert.equal(
    harness.root.getAttribute && harness.root.getAttribute('data-mpr-sticky'),
    null,
    'header root clears non-sticky override when sticky is true',
  );
});

test('mpr-footer sticky attribute controls root sticky dataset', () => {
  resetEnvironment();
  loadLibrary();
  const harness = createFooterElementHarness();
  const footerElement = harness.element;
  footerElement.setAttribute('sticky', 'false');
  footerElement.connectedCallback();

  const spacer = footerElement.querySelector('[data-mpr-footer="sticky-spacer"]');
  assert.ok(spacer, 'sticky spacer renders after initialization');

  assert.equal(
    footerElement.dataset.sticky,
    'false',
    'sticky attribute reflected into footer dataset',
  );
  assert.equal(
    harness.root.getAttribute && harness.root.getAttribute('data-mpr-sticky'),
    'false',
    'footer root marked non-sticky when sticky="false"',
  );
  assert.equal(
    footerElement.getAttribute('data-mpr-sticky'),
    'false',
    'footer host marked non-sticky when sticky="false"',
  );
  assert.equal(spacer.style.height, '0px', 'sticky spacer collapsed when sticky is false');

  footerElement.setAttribute('sticky', 'true');

  assert.equal(
    harness.root.getAttribute && harness.root.getAttribute('data-mpr-sticky'),
    null,
    'footer root clears non-sticky flag when sticky is true',
  );
  assert.equal(
    footerElement.getAttribute('data-mpr-sticky'),
    null,
    'footer host clears non-sticky flag when sticky is true',
  );
  assert.equal(
    footerElement.dataset.sticky,
    'true',
    'footer dataset updated to reflect sticky attribute',
  );
  assert.notEqual(spacer.style.height, '0px', 'sticky spacer reserves footer height when sticky is true');
});

test('mpr-user renders avatar modes from TAuth profile data', () => {
  const cases = [
    {
      label: 'avatar-only',
      displayMode: 'avatar',
      expectedName: '',
      expectedAvatar: 'https://cdn.example.com/avatar.png',
      customAvatarUrl: null,
    },
    {
      label: 'avatar-name',
      displayMode: 'avatar-name',
      expectedName: 'Ada',
      expectedAvatar: 'https://cdn.example.com/avatar.png',
      customAvatarUrl: null,
    },
    {
      label: 'avatar-full-name',
      displayMode: 'avatar-full-name',
      expectedName: 'Ada Lovelace',
      expectedAvatar: 'https://cdn.example.com/avatar.png',
      customAvatarUrl: null,
    },
    {
      label: 'custom-avatar',
      displayMode: 'custom-avatar',
      expectedName: '',
      expectedAvatar: 'https://cdn.example.com/custom.png',
      customAvatarUrl: 'https://cdn.example.com/custom.png',
    },
  ];

  cases.forEach((testCase) => {
    resetEnvironment();
    loadLibrary();
    global.getCurrentUser = function getCurrentUser() {
      return {
        display: 'Ada Lovelace',
        given_name: 'Ada',
        avatar_url: 'https://cdn.example.com/avatar.png',
        user_email: 'ada@example.com',
      };
    };
    global.logout = function logout() {
      return Promise.resolve();
    };
    global.setAuthTenantId = function setAuthTenantId() {};

    const harness = createUserElementHarness();
    const element = harness.element;
    element.setAttribute('display-mode', testCase.displayMode);
    element.setAttribute('logout-url', '#signed-out');
    element.setAttribute('logout-label', 'Log out');
    setGoogleAuthConfig(element);
    if (testCase.customAvatarUrl) {
      element.setAttribute('avatar-url', testCase.customAvatarUrl);
    }

    element.connectedCallback();

    assert.equal(
      element.getAttribute('data-mpr-user-status'),
      'authenticated',
      `${testCase.label}: sets authenticated status`,
    );
    assert.equal(
      harness.name.textContent,
      testCase.expectedName,
      `${testCase.label}: renders expected name`,
    );
    assert.equal(
      harness.avatarImage.attributes && harness.avatarImage.attributes.src,
      testCase.expectedAvatar,
      `${testCase.label}: renders expected avatar url`,
    );
  });
});

test('mpr-user renders its default avatar for a provider profile without an avatar', () => {
  resetEnvironment();
  loadLibrary();
  global.getCurrentUser = function getCurrentUser() {
    return {
      display: 'MPR UI Apple Demo User',
      user_email: 'apple-demo@mprlab.local',
    };
  };
  global.logout = function logout() {
    return Promise.resolve();
  };
  global.setAuthTenantId = function setAuthTenantId() {};

  const harness = createUserElementHarness();
  const element = harness.element;
  element.setAttribute('display-mode', 'avatar');
  element.setAttribute('logout-url', '#signed-out');
  element.setAttribute('logout-label', 'Log out');
  setGoogleAuthConfig(element);

  element.connectedCallback();

  assert.equal(element.getAttribute('data-mpr-user-status'), 'authenticated');
  assert.match(
    harness.avatarImage.attributes && harness.avatarImage.attributes.src,
    /^data:image\/svg\+xml,/,
  );
  assert.equal(element.getAttribute('data-mpr-user-error'), null);
});

test('mpr-user renders menu items when configured', () => {
  resetEnvironment();
  loadLibrary();
  global.getCurrentUser = function getCurrentUser() {
    return {
      display: 'Ada Lovelace',
      given_name: 'Ada',
      avatar_url: 'https://cdn.example.com/avatar.png',
      user_email: 'ada@example.com',
    };
  };
  global.logout = function logout() {
    return Promise.resolve();
  };
  global.setAuthTenantId = function setAuthTenantId() {};

  const harness = createUserElementHarness();
  const element = harness.element;
  element.setAttribute('display-mode', 'avatar-name');
  element.setAttribute('logout-url', '#signed-out');
  element.setAttribute('logout-label', 'Log out');
  setGoogleAuthConfig(element);
  element.setAttribute(
    'menu-items',
    JSON.stringify([
      { label: 'Account settings', href: '/settings' },
      { label: 'Billing', href: '/billing' },
    ]),
  );

  element.connectedCallback();

  assert.match(
    element.innerHTML,
    /data-mpr-user="menu-item"[^>]*>Account settings</,
    'menu item labels render above logout',
  );
  assert.match(
    element.innerHTML,
    /data-mpr-user="menu-item"[^>]*href="\/billing"/,
    'menu item hrefs are rendered',
  );
});

test('mpr-user dispatches menu-item events for action items', () => {
  resetEnvironment();
  loadLibrary();
  global.getCurrentUser = function getCurrentUser() {
    return {
      display: 'Ada Lovelace',
      given_name: 'Ada',
      avatar_url: 'https://cdn.example.com/avatar.png',
      user_email: 'ada@example.com',
    };
  };
  global.logout = function logout() {
    return Promise.resolve();
  };
  global.setAuthTenantId = function setAuthTenantId() {};

  const menuItems = [
    { label: 'Open settings', action: 'open-settings' },
    { label: 'Billing', href: '/billing' },
  ];
  const harness = createUserElementHarness({ menuItems });
  const element = harness.element;
  element.setAttribute('display-mode', 'avatar-name');
  element.setAttribute('logout-url', '#signed-out');
  element.setAttribute('logout-label', 'Log out');
  setGoogleAuthConfig(element);
  element.setAttribute('menu-items', JSON.stringify(menuItems));

  element.connectedCallback();

  harness.menuItems[0].dispatchEvent({
    type: 'click',
    preventDefault: function preventDefault() {},
  });

  const menuItemEvent = element.__dispatchedEvents.find(
    (eventEntry) => eventEntry.type === 'mpr-user:menu-item',
  );
  assert.ok(menuItemEvent, 'menu-item event dispatched for action items');
  assert.deepEqual(menuItemEvent.detail, {
    action: 'open-settings',
    label: 'Open settings',
    index: 0,
  });
});

test('mpr-user toggles menu and triggers logout redirect', async () => {
  resetEnvironment();
  loadLibrary();
  global.getCurrentUser = function getCurrentUser() {
    return {
      display: 'Ada Lovelace',
      given_name: 'Ada',
      avatar_url: 'https://cdn.example.com/avatar.png',
      user_email: 'ada@example.com',
    };
  };
  let logoutCalled = false;
  global.logout = function logout() {
    logoutCalled = true;
    return Promise.resolve();
  };
  const tenantCalls = [];
  global.setAuthTenantId = function setAuthTenantId(value) {
    tenantCalls.push(value);
  };
  const locationCalls = [];
  global.location = {
    assign: function assign(url) {
      locationCalls.push(url);
    },
  };

  const harness = createUserElementHarness();
  const element = harness.element;
  element.setAttribute('display-mode', 'avatar');
  element.setAttribute('logout-url', '#signed-out');
  element.setAttribute('logout-label', 'Log out');
  setGoogleAuthConfig(element);

  element.connectedCallback();

  harness.trigger.dispatchEvent({ type: 'click', preventDefault() {} });
  assert.equal(
    element.getAttribute('data-mpr-user-open'),
    'true',
    'user menu opens after trigger click',
  );

  harness.logoutButton.dispatchEvent({ type: 'click', preventDefault() {} });
  await flushAsync();

  assert.equal(logoutCalled, true, 'logout helper invoked');
  assert.deepEqual(locationCalls, ['#signed-out'], 'redirects to logout url');
  assert.ok(
    tenantCalls.indexOf('tenant-test') !== -1,
    'tenant id configured before logout',
  );
  const logoutEvent = element.__dispatchedEvents.find(
    (eventEntry) => eventEntry.type === 'mpr-user:logout',
  );
  assert.ok(logoutEvent, 'logout event dispatched');
});

test('mpr-user validates required attributes', () => {
  const cases = [
    {
      label: 'missing display mode',
      attributes: {
        'logout-url': '#signed-out',
        'logout-label': 'Log out',
        'auth-config': JSON.stringify(createGoogleAuthConfig()),
      },
      expectedError: 'mpr-ui.user.invalid_display_mode',
    },
    {
      label: 'missing logout url',
      attributes: {
        'display-mode': 'avatar',
        'logout-label': 'Log out',
        'auth-config': JSON.stringify(createGoogleAuthConfig()),
      },
      expectedError: 'mpr-ui.user.missing_logout_url',
    },
    {
      label: 'missing logout label',
      attributes: {
        'display-mode': 'avatar',
        'logout-url': '#signed-out',
        'auth-config': JSON.stringify(createGoogleAuthConfig()),
      },
      expectedError: 'mpr-ui.user.missing_logout_label',
    },
    {
      label: 'missing auth config',
      attributes: {
        'display-mode': 'avatar',
        'logout-url': '#signed-out',
        'logout-label': 'Log out',
      },
      expectedError: 'mpr-ui.auth.config_value_required',
    },
    {
      label: 'missing custom avatar url',
      attributes: {
        'display-mode': 'custom-avatar',
        'logout-url': '#signed-out',
        'logout-label': 'Log out',
        'auth-config': JSON.stringify(createGoogleAuthConfig()),
      },
      expectedError: 'mpr-ui.user.missing_custom_avatar',
    },
    {
      label: 'invalid menu items',
      attributes: {
        'display-mode': 'avatar',
        'logout-url': '#signed-out',
        'logout-label': 'Log out',
        'auth-config': JSON.stringify(createGoogleAuthConfig()),
        'menu-items': 'not-json',
      },
      expectedError: 'mpr-ui.user.invalid_menu_items',
    },
    {
      label: 'menu item missing href or action',
      attributes: {
        'display-mode': 'avatar',
        'logout-url': '#signed-out',
        'logout-label': 'Log out',
        'auth-config': JSON.stringify(createGoogleAuthConfig()),
        'menu-items': '[{"label":"Settings"}]',
      },
      expectedError: 'mpr-ui.user.invalid_menu_items',
    },
    {
      label: 'menu item with action and href',
      attributes: {
        'display-mode': 'avatar',
        'logout-url': '#signed-out',
        'logout-label': 'Log out',
        'auth-config': JSON.stringify(createGoogleAuthConfig()),
        'menu-items': '[{"label":"Settings","href":"/settings","action":"open-settings"}]',
      },
      expectedError: 'mpr-ui.user.invalid_menu_items',
    },
  ];

  cases.forEach((testCase) => {
    resetEnvironment();
    loadLibrary();
    global.getCurrentUser = function getCurrentUser() {
      return null;
    };
    global.logout = function logout() {
      return Promise.resolve();
    };
    global.setAuthTenantId = function setAuthTenantId() {};

    const harness = createUserElementHarness();
    const element = harness.element;
    Object.keys(testCase.attributes).forEach((attributeName) => {
      element.setAttribute(attributeName, testCase.attributes[attributeName]);
    });

    element.connectedCallback();

    assert.equal(
      element.getAttribute('data-mpr-user-error'),
      testCase.expectedError,
      `${testCase.label}: exposes error code`,
    );
    const errorEvent = element.__dispatchedEvents.find(
      (eventEntry) => eventEntry.type === 'mpr-user:error',
    );
    assert.ok(errorEvent, `${testCase.label}: error event dispatched`);
    assert.equal(
      errorEvent && errorEvent.detail && errorEvent.detail.code,
      testCase.expectedError,
      `${testCase.label}: error code details match`,
    );
  });
});

test('F007: password auth modes submit through the owning controller without exposing credentials', async () => {
  resetEnvironment();
  const library = loadLibrary();
  const PasswordAuthElement = global.customElements.get('mpr-password-auth');
  assert.ok(PasswordAuthElement, 'mpr-password-auth is defined');
  const authConfig = createPasswordAccountAuthConfig();
  const normalizedOptions = library.createAuthOptions(authConfig);
  const modeCases = [
    { mode: 'login', values: { email: 'login@example.com', password: 'login-secret' } },
    { mode: 'signup', values: { displayName: 'Signup Reader', email: 'signup@example.com', password: 'signup-secret' } },
    { mode: 'verify-email', values: { token: 'verification-secret' } },
    { mode: 'reset-start', values: { email: 'reset@example.com' } },
    { mode: 'reset-complete', values: { token: 'reset-token-secret', password: 'reset-secret' } },
  ];

  for (const modeCase of modeCases) {
    const calls = [];
    const controller = {
      host: createStubNode({ supportsEvents: true }),
      state: {
        status: 'unauthenticated',
        profile: null,
        options: normalizedOptions,
      },
      performPasswordAction(mode, request) {
        calls.push({ mode, request });
        return Promise.resolve({ action: mode, status: 'accepted' });
      },
      performAccountAction() {
        return Promise.resolve();
      },
    };
    const element = attachChildTreeApi(
      attachHostApi(new PasswordAuthElement(), new Map()),
    );
    element.ownerDocument = global.document;
    element.__authControllerOverride = controller;
    element.setAttribute('mode', modeCase.mode);
    element.setAttribute('auth-config', JSON.stringify(authConfig));
    element.connectedCallback();

    const inputs = walkStubTree(element).filter((node) => typeof node.name === 'string');
    inputs.forEach((input) => {
      input.value = modeCase.values[input.name];
    });
    const form = walkStubTree(element).find((node) => node.tagName === 'FORM');
    assert.ok(form, `${modeCase.mode}: form rendered`);
    form.dispatchEvent({
      type: 'submit',
      preventDefault() {},
    });
    assert.equal(element.getAttribute('data-mpr-password-auth-status'), 'loading');
    assert.equal(
      walkStubTree(element).find((node) => node.tagName === 'BUTTON').disabled,
      true,
      `${modeCase.mode}: submit disables while the action is pending`,
    );
    await flushAsync();

    assert.deepEqual(calls, [{ mode: modeCase.mode, request: modeCase.values }]);
    assert.equal(element.getAttribute('data-mpr-password-auth-status'), 'success');
    const eventText = JSON.stringify(element.__dispatchedEvents);
    Object.values(modeCase.values).forEach((value) => {
      if (String(value).includes('secret')) {
        assert.equal(eventText.includes(value), false, `${modeCase.mode}: secrets stay out of events`);
      }
    });
    inputs.forEach((input) => {
      if (input.type === 'password' || input.name === 'token') {
        assert.equal(input.value, '', `${modeCase.mode}: secret field clears after submit`);
      }
    });
  }
});

test('F007: account panel actions require shared authenticated state and submit safe requests', async () => {
  resetEnvironment();
  const library = loadLibrary();
  const AccountPanelElement = global.customElements.get('mpr-account-panel');
  assert.ok(AccountPanelElement, 'mpr-account-panel is defined');
  const authConfig = createPasswordAccountAuthConfig();
  const normalizedOptions = library.createAuthOptions(authConfig);
  const actionCases = [
    {
      action: 'password-change',
      values: { currentPassword: 'current-secret', newPassword: 'new-secret' },
    },
    {
      action: 'password-link-start',
      values: { email: 'linked@example.com', password: 'link-secret' },
    },
    { action: 'password-link-verify', values: { token: 'link-token-secret' } },
    {
      action: 'unlink',
      values: { identity: '0' },
      identities: [
        {
          provider: 'google',
          providerId: 'google-subject',
          label: 'Google sign-in',
        },
      ],
      expectedRequest: { provider: 'google', providerId: 'google-subject' },
    },
    { action: 'disable', values: {} },
  ];

  for (const actionCase of actionCases) {
    const calls = [];
    const controller = {
      host: createStubNode({ supportsEvents: true }),
      state: {
        status: 'authenticated',
        profile: { user_id: 'account-id', user_email: 'account@example.com' },
        options: normalizedOptions,
      },
      performPasswordAction() {
        return Promise.resolve();
      },
      performAccountAction(action, request) {
        calls.push({ action, request });
        return Promise.resolve({ action, status: 'updated' });
      },
    };
    const element = attachChildTreeApi(
      attachHostApi(new AccountPanelElement(), new Map()),
    );
    element.ownerDocument = global.document;
    element.__authControllerOverride = controller;
    element.setAttribute('action', actionCase.action);
    element.setAttribute('auth-config', JSON.stringify(authConfig));
    if (actionCase.identities) {
      element.setAttribute('identities', JSON.stringify(actionCase.identities));
    }
    element.connectedCallback();

    const inputs = walkStubTree(element).filter((node) => typeof node.name === 'string');
    inputs.forEach((input) => {
      input.value = actionCase.values[input.name];
    });
    const form = walkStubTree(element).find((node) => node.tagName === 'FORM');
    assert.ok(form, `${actionCase.action}: form rendered`);
    form.dispatchEvent({ type: 'submit', preventDefault() {} });
    assert.equal(element.getAttribute('data-mpr-account-panel-status'), 'loading');
    await flushAsync();

    assert.deepEqual(calls, [
      {
        action: actionCase.action,
        request: actionCase.expectedRequest || actionCase.values,
      },
    ]);
    assert.equal(element.getAttribute('data-mpr-account-panel-status'), 'success');
    const eventText = JSON.stringify(element.__dispatchedEvents);
    Object.values(actionCase.values).forEach((value) => {
      if (String(value).includes('secret')) {
        assert.equal(eventText.includes(value), false, `${actionCase.action}: secrets stay out of events`);
      }
    });
  }

  const unauthenticatedController = {
    host: createStubNode({ supportsEvents: true }),
    state: { status: 'unauthenticated', profile: null, options: normalizedOptions },
    performPasswordAction() {},
    performAccountAction() {},
  };
  const unauthenticatedElement = attachChildTreeApi(
    attachHostApi(new AccountPanelElement(), new Map()),
  );
  unauthenticatedElement.ownerDocument = global.document;
  unauthenticatedElement.__authControllerOverride = unauthenticatedController;
  unauthenticatedElement.setAttribute('action', 'unlink');
  unauthenticatedElement.setAttribute('auth-config', JSON.stringify(authConfig));
  unauthenticatedElement.connectedCallback();
  assert.equal(
    unauthenticatedElement.getAttribute('data-mpr-account-panel-status'),
    'unauthenticated',
  );
  assert.equal(
    walkStubTree(unauthenticatedElement).some((node) => node.tagName === 'FORM'),
    false,
  );
});

test('F016: Google redirects cannot initialize the GIS account-link control', () => {
  resetEnvironment();
  const library = loadLibrary();
  const AccountPanelElement = global.customElements.get('mpr-account-panel');
  const authConfig = createPasswordAccountAuthConfig();
  authConfig.providers.google = { enabled: true, startPath: '/auth/google/start', returnTo: '/app/' };
  const panel = attachChildTreeApi(attachHostApi(new AccountPanelElement(), new Map()));
  panel.ownerDocument = global.document;
  panel.__authControllerOverride = {
    host: createStubNode({ supportsEvents: true }),
    state: { status: 'unauthenticated', profile: null, options: library.createAuthOptions(authConfig) },
  };
  panel.setAttribute('action', 'google-link');
  panel.setAttribute('auth-config', JSON.stringify(authConfig));
  panel.connectedCallback();
  assert.equal(panel.getAttribute('data-mpr-account-panel-error'), 'mpr-ui.auth.provider_disabled');
});

test('B061: account panel renders the official nonce-bound Google link button', async () => {
  resetEnvironment();
  let credentialHandler;
  let renderConfig;
  let renderTarget;
  global.google = {
    accounts: {
      id: {
        initialize(config) { credentialHandler = config.callback; },
        renderButton(target, config) {
          renderTarget = target;
          renderConfig = config;
          target.appendChild(createStubNode({ attributes: true }));
        },
      },
    },
  };
  const library = loadLibrary();
  const AccountPanelElement = global.customElements.get('mpr-account-panel');
  const authConfig = createPasswordAccountAuthConfig();
  const normalizedOptions = library.createAuthOptions(authConfig);
  global.requestNonce = () => Promise.resolve('google-link-nonce');
  const nonceController = library.createAuthHeader(
    attachHostApi(new global.HTMLElement(), new Map()), authConfig,
  );
  const calls = [];
  const controller = {
    host: createStubNode({ supportsEvents: true }),
    state: {
      status: 'authenticated',
      profile: { user_id: 'account-id', user_email: 'account@example.com' },
      options: normalizedOptions,
    },
    performPasswordAction() {
      return Promise.resolve();
    },
    performAccountAction() {
      return Promise.resolve();
    },
    prepareGoogleNonce: nonceController.prepareGoogleNonce,
    startGoogleLink(credentialResponse, nonceToken) {
      calls.push({ credentialResponse, nonceToken });
      return Promise.resolve({ action: 'google-link', status: 'updated' });
    },
  };
  const element = attachChildTreeApi(
    attachHostApi(new AccountPanelElement(), new Map()),
  );
  element.ownerDocument = global.document;
  element.__authControllerOverride = controller;
  element.setAttribute('action', 'google-link');
  element.setAttribute('auth-config', JSON.stringify(authConfig));
  element.connectedCallback();
  await flushAsync();

  assert.ok(renderConfig, 'Google Identity renders the account-link button');
  assert.equal(renderConfig.text, 'continue_with');
  assert.equal(
    walkStubTree(element).some(
      (node) => node.tagName === 'BUTTON' && node.textContent === 'Link Google',
    ),
    false,
    'the obsolete custom submit button is absent',
  );

  renderConfig.click_listener();
  assert.equal(element.getAttribute('data-mpr-account-panel-status'), 'loading');
  await credentialHandler(
    { credential: 'google-link-credential', state: renderConfig.state },
    'google-link-nonce',
  );
  await flushAsync();

  assert.deepEqual(calls, [
    {
      credentialResponse: { credential: 'google-link-credential', state: renderConfig.state },
      nonceToken: 'google-link-nonce',
    },
  ]);
  assert.equal(element.getAttribute('data-mpr-account-panel-status'), 'success');
  element.disconnectedCallback();
  delete global.requestNonce;
  assert.equal(renderTarget.children.length, 0, 'disconnect clears the rendered GIS control');
});

test('F007: unlink requires configured identities and renders only their labels', () => {
  const cases = [
    {
      label: 'missing identities',
      value: null,
      code: 'mpr-ui.account_panel.identities_required',
    },
    {
      label: 'malformed identities',
      value: '{',
      code: 'mpr-ui.account_panel.identities_invalid',
    },
    {
      label: 'empty identities',
      value: '[]',
      code: 'mpr-ui.account_panel.identities_required',
    },
    {
      label: 'unknown identity key',
      value: JSON.stringify([
        {
          provider: 'google',
          providerId: 'subject',
          label: 'Google sign-in',
          legacyId: 'subject',
        },
      ]),
      code: 'mpr-ui.account_panel.identity_invalid',
    },
  ];

  cases.forEach((testCase) => {
    resetEnvironment();
    const library = loadLibrary();
    const AccountPanelElement = global.customElements.get('mpr-account-panel');
    const authConfig = createPasswordAccountAuthConfig();
    const controller = {
      host: createStubNode({ supportsEvents: true }),
      state: {
        status: 'authenticated',
        profile: { user_id: 'account-id', user_email: 'account@example.com' },
        options: library.createAuthOptions(authConfig),
      },
      performPasswordAction() {},
      performAccountAction() {},
    };
    const element = attachChildTreeApi(
      attachHostApi(new AccountPanelElement(), new Map()),
    );
    element.ownerDocument = global.document;
    element.__authControllerOverride = controller;
    element.setAttribute('action', 'unlink');
    element.setAttribute('auth-config', JSON.stringify(authConfig));
    if (testCase.value !== null) {
      element.setAttribute('identities', testCase.value);
    }
    element.connectedCallback();

    assert.equal(
      element.getAttribute('data-mpr-account-panel-error'),
      testCase.code,
      testCase.label,
    );
    assert.equal(
      walkStubTree(element).some((node) => node.tagName === 'FORM'),
      false,
      testCase.label,
    );
  });
});

test('F010: obsolete challenge display attributes cannot expose tokens', async () => {
  resetEnvironment();
  const library = loadLibrary();
  const PasswordAuthElement = global.customElements.get('mpr-password-auth');
  const authConfig = createPasswordAccountAuthConfig();
  let capturedResultOptions = null;
  const controller = {
    host: createStubNode({ supportsEvents: true }),
    state: {
      status: 'unauthenticated',
      profile: null,
      options: library.createAuthOptions(authConfig),
    },
    performPasswordAction(_mode, _request, resultOptions) {
      capturedResultOptions = resultOptions;
      return Promise.resolve({
        action: 'signup',
        status: 'accepted',
        challengeToken: 'local-fixture-token',
      });
    },
    performAccountAction() {},
  };
  const element = attachChildTreeApi(
    attachHostApi(new PasswordAuthElement(), new Map()),
  );
  element.ownerDocument = global.document;
  element.__authControllerOverride = controller;
  element.setAttribute('mode', 'signup');
  element.setAttribute('auth-config', JSON.stringify(authConfig));
  element.setAttribute('display-challenge-token', '');
  element.connectedCallback();
  const inputs = walkStubTree(element).filter((node) => node.tagName === 'INPUT');
  inputs.forEach((input) => {
    input.value = input.name === 'email' ? 'local@example.com' : 'local-password';
  });
  const form = walkStubTree(element).find((node) => node.tagName === 'FORM');
  form.dispatchEvent({ type: 'submit', preventDefault() {} });
  await flushAsync();

  assert.equal(capturedResultOptions, undefined);
  const statusElement = walkStubTree(element).find(
    (node) => node.className === 'mpr-auth-form__status',
  );
  assert.equal(statusElement.textContent, 'Completed.');
  assert.equal(
    JSON.stringify(element.__dispatchedEvents).includes('local-fixture-token'),
    false,
  );
});

test('F007: password auth disabled and error states are explicit and stable', async () => {
  resetEnvironment();
  const library = loadLibrary();
  const PasswordAuthElement = global.customElements.get('mpr-password-auth');
  const authConfig = createPasswordAccountAuthConfig();
  const normalizedOptions = library.createAuthOptions(authConfig);
  let disabledSubmissionCount = 0;
  const disabledController = {
    host: createStubNode({ supportsEvents: true }),
    state: { status: 'unauthenticated', profile: null, options: normalizedOptions },
    performPasswordAction() {
      disabledSubmissionCount += 1;
      return Promise.resolve();
    },
    performAccountAction() {
      return Promise.resolve();
    },
  };
  const disabledElement = attachChildTreeApi(
    attachHostApi(new PasswordAuthElement(), new Map()),
  );
  disabledElement.ownerDocument = global.document;
  disabledElement.__authControllerOverride = disabledController;
  disabledElement.setAttribute('mode', 'login');
  disabledElement.setAttribute('auth-config', JSON.stringify(authConfig));
  disabledElement.setAttribute('disabled', '');
  disabledElement.connectedCallback();
  const disabledForm = walkStubTree(disabledElement).find(
    (node) => node.tagName === 'FORM',
  );
  const disabledControls = walkStubTree(disabledElement).filter(
    (node) => node.tagName === 'INPUT' || node.tagName === 'BUTTON',
  );
  assert.ok(disabledControls.length > 0);
  disabledControls.forEach((control) => assert.equal(control.disabled, true));
  disabledForm.dispatchEvent({ type: 'submit', preventDefault() {} });
  assert.equal(disabledSubmissionCount, 0);

  const actionError = Object.assign(new Error('Password login rejected'), {
    code: 'mpr-ui.auth.password_login_failed',
  });
  const errorController = {
    host: createStubNode({ supportsEvents: true }),
    state: { status: 'unauthenticated', profile: null, options: normalizedOptions },
    performPasswordAction() {
      return Promise.reject(actionError);
    },
    performAccountAction() {
      return Promise.resolve();
    },
  };
  const errorElement = attachChildTreeApi(
    attachHostApi(new PasswordAuthElement(), new Map()),
  );
  errorElement.ownerDocument = global.document;
  errorElement.__authControllerOverride = errorController;
  errorElement.setAttribute('mode', 'login');
  errorElement.setAttribute('auth-config', JSON.stringify(authConfig));
  errorElement.connectedCallback();
  const errorInputs = walkStubTree(errorElement).filter(
    (node) => node.tagName === 'INPUT',
  );
  errorInputs.forEach((input) => {
    input.value = input.name === 'email' ? 'error@example.com' : 'error-secret';
  });
  const errorForm = walkStubTree(errorElement).find((node) => node.tagName === 'FORM');
  errorForm.dispatchEvent({ type: 'submit', preventDefault() {} });
  await flushAsync();
  assert.equal(errorElement.getAttribute('data-mpr-password-auth-status'), 'error');
  assert.equal(
    errorElement.getAttribute('data-mpr-password-auth-error'),
    'mpr-ui.auth.password_login_failed',
  );
  assert.equal(JSON.stringify(errorElement.__dispatchedEvents).includes('error-secret'), false);
});

test('F007: shared TAuth actions use explicit paths, tenant headers, and sanitized results', async () => {
  resetEnvironment();
  const library = loadLibrary();
  const authConfig = createPasswordAccountAuthConfig({
    tauthUrl: 'https://auth.example.test',
    tenantId: 'account-tenant',
  });
  const requests = [];
  global.fetch = async function captureActionRequest(url, options) {
    requests.push({ url, options });
    if (String(url).endsWith('/auth/password/reset/start')) {
      return {
        ok: true,
        status: 202,
        json: async function challengePayload() {
          return {
            status: 'accepted',
            expires_unix: 12345,
            reset_token: 'server-reset-secret',
          };
        },
      };
    }
    if (String(url).endsWith('/auth/account/disable')) {
      return { ok: true, status: 204 };
    }
    return {
      ok: true,
      status: 200,
      json: async function profilePayload() {
        return {
          user_id: 'account-id',
          user_email: 'account@example.com',
          display: 'Account User',
        };
      },
    };
  };
  const host = createStubNode({ supportsEvents: true, attributes: true });
  const controller = library.createAuthHeader(host, authConfig);
  controller.setAuthenticatedForTesting({
    user_id: 'account-id',
    user_email: 'account@example.com',
  });

  await controller.performPasswordAction('login', {
    email: 'account@example.com',
    password: 'login-secret',
  });
  await controller.performPasswordAction('reset-complete', {
    token: 'reset-token-secret',
    password: 'reset-password-secret',
  });
  assert.equal(controller.state.status, 'authenticated');
  assert.equal(controller.state.profile.user_id, 'account-id');
  const challengeResult = await controller.performPasswordAction('reset-start', {
    email: 'account@example.com',
  });
  await controller.performAccountAction('password-change', {
    currentPassword: 'current-secret',
    newPassword: 'new-secret',
  });
  await controller.performAccountAction('disable', {});

  assert.equal(requests[0].url, 'https://auth.example.test/auth/password/login');
  assert.deepEqual(JSON.parse(requests[0].options.body), {
    email: 'account@example.com',
    password: 'login-secret',
  });
  requests.forEach((request) => {
    assert.equal(request.options.credentials, 'include');
    assert.equal(request.options.headers['X-Requested-With'], 'XMLHttpRequest');
    assert.equal(request.options.headers['X-TAuth-Tenant'], 'account-tenant');
  });
  assert.deepEqual(challengeResult, {
    action: 'reset-start',
    status: 'accepted',
    expiresUnix: 12345,
  });
  assert.equal(JSON.stringify(challengeResult).includes('server-reset-secret'), false);
  assert.equal(controller.state.status, 'unauthenticated');
  assert.equal(controller.state.profile, null);
  controller.destroy();
});

test('F010: challenge results never expose server-returned tokens', async () => {
  resetEnvironment();
  const library = loadLibrary();
  const authConfig = createPasswordAccountAuthConfig({
    tauthUrl: 'https://auth.example.test',
    tenantId: 'challenge-tenant',
  });
  const tokenByPath = {
    '/auth/password/signup': ['verification_token', 'signup-fixture-token'],
    '/auth/password/reset/start': ['reset_token', 'reset-fixture-token'],
    '/auth/account/password/link/start': [
      'verification_token',
      'link-fixture-token',
    ],
  };
  global.fetch = async function returnChallengeToken(url) {
    const requestPath = new URL(String(url)).pathname;
    const tokenEntry = tokenByPath[requestPath];
    assert.ok(tokenEntry, `Unexpected challenge request: ${requestPath}`);
    return {
      ok: true,
      status: 202,
      json: async function challengePayload() {
        return {
          status: 'accepted',
          expires_unix: 12345,
          [tokenEntry[0]]: tokenEntry[1],
        };
      },
    };
  };
  const host = createStubNode({ supportsEvents: true, attributes: true });
  const controller = library.createAuthHeader(host, authConfig);

  const signupResult = await controller.performPasswordAction(
    'signup',
    { displayName: 'Signup Reader', email: 'signup@example.com', password: 'signup-password' },
    { includeChallengeToken: true },
  );
  const resetResult = await controller.performPasswordAction(
    'reset-start',
    { email: 'reset@example.com' },
    { includeChallengeToken: true },
  );
  controller.setAuthenticatedForTesting({
    user_id: 'account-id',
    user_email: 'account@example.com',
  });
  const linkResult = await controller.performAccountAction(
    'password-link-start',
    { email: 'link@example.com', password: 'link-password' },
    { includeChallengeToken: true },
  );

  assert.equal(signupResult.challengeToken, undefined);
  assert.equal(resetResult.challengeToken, undefined);
  assert.equal(linkResult.challengeToken, undefined);
  const eventText = JSON.stringify(host.__dispatchedEvents || []);
  Object.values(tokenByPath).forEach((tokenEntry) => {
    assert.equal(eventText.includes(tokenEntry[1]), false);
  });
  controller.destroy();
});

test('F007: in-flight password actions cannot update a changed auth lifecycle', async () => {
  resetEnvironment();
  const library = loadLibrary();
  const initialConfig = createPasswordAccountAuthConfig({
    tauthUrl: 'https://auth.initial.test',
    tenantId: 'lifecycle-tenant',
  });
  let resolveActionResponse;
  global.fetch = function holdPasswordAction() {
    return new Promise((resolve) => {
      resolveActionResponse = resolve;
    });
  };
  const host = createStubNode({ supportsEvents: true, attributes: true });
  const controller = library.createAuthHeader(host, initialConfig);
  const actionPromise = controller.performPasswordAction('login', {
    email: 'lifecycle@example.com',
    password: 'lifecycle-secret',
  });

  controller.updateOptions(
    createPasswordAccountAuthConfig({
      tauthUrl: 'https://auth.current.test',
      tenantId: 'lifecycle-tenant',
    }),
  );
  resolveActionResponse({
    ok: true,
    status: 200,
    json: async function currentProfilePayload() {
      return {
        user_id: 'obsolete-profile',
        user_email: 'obsolete@example.com',
      };
    },
  });

  await assert.rejects(
    actionPromise,
    (error) => error.code === 'mpr-ui.auth.recovery_lifecycle_changed',
  );
  assert.equal(controller.state.status, 'unauthenticated');
  assert.equal(controller.state.profile, null);
  const dispatchedEvents = host.__dispatchedEvents || [];
  assert.equal(
    JSON.stringify(dispatchedEvents).includes('lifecycle-secret'),
    false,
  );
  assert.equal(
    dispatchedEvents.some(
      (eventEntry) =>
        eventEntry.type === 'mpr-ui:auth:error' &&
        eventEntry.detail.code === 'mpr-ui.auth.recovery_lifecycle_changed',
    ),
    false,
  );
  controller.destroy();
});

test('F007: sign-out invalidates delayed account responses', async () => {
  resetEnvironment();
  const library = loadLibrary();
  const authConfig = createPasswordAccountAuthConfig({
    tauthUrl: 'https://auth.example.test',
    tenantId: 'signout-race-tenant',
  });
  let resolveAccountResponse;
  global.fetch = function routeSignOutRaceRequest(url) {
    if (String(url).endsWith('/auth/account/password/change')) {
      return new Promise((resolve) => {
        resolveAccountResponse = resolve;
      });
    }
    if (String(url).endsWith('/auth/logout')) {
      return Promise.resolve({ ok: true, status: 204 });
    }
    throw new Error('Unexpected request: ' + String(url));
  };
  const host = createStubNode({ supportsEvents: true, attributes: true });
  const controller = library.createAuthHeader(host, authConfig);
  controller.setAuthenticatedForTesting({
    user_id: 'race-account',
    user_email: 'race@example.com',
  });

  const accountPromise = controller.performAccountAction('password-change', {
    currentPassword: 'current-password',
    newPassword: 'new-password',
  });
  await controller.signOut();
  resolveAccountResponse({
    ok: true,
    status: 200,
    json: async function delayedProfile() {
      return { user_id: 'race-account', user_email: 'race@example.com' };
    },
  });

  await assert.rejects(
    accountPromise,
    (error) => error.code === 'mpr-ui.auth.recovery_lifecycle_changed',
  );
  assert.equal(controller.state.status, 'unauthenticated');
  assert.equal(controller.state.profile, null);
  controller.destroy();
});

test('F007: Google linking resolves only after credential exchange', async () => {
  resetEnvironment();
  const library = loadLibrary();
  const authConfig = createPasswordAccountAuthConfig({
    tauthUrl: 'https://auth.example.test',
    tenantId: 'google-link-tenant',
  });
  let resolveGoogleLinkResponse;
  global.fetch = function holdGoogleLinkResponse(url, request) {
    assert.equal(String(url), 'https://auth.example.test/auth/account/google/link');
    assert.deepEqual(JSON.parse(request.body), {
      google_id_token: 'google-link-credential',
      nonce_token: 'google-link-nonce',
    });
    return new Promise((resolve) => {
      resolveGoogleLinkResponse = resolve;
    });
  };
  const host = createStubNode({ supportsEvents: true, attributes: true });
  const controller = library.createAuthHeader(host, authConfig);
  controller.setAuthenticatedForTesting({
    user_id: 'account-id',
    user_email: 'account@example.com',
  });
  let linkCompleted = false;
  const linkPromise = controller.startGoogleLink(
    { credential: 'google-link-credential' },
    'google-link-nonce',
  ).then((result) => {
    linkCompleted = true;
    return result;
  });
  await flushAsync();
  assert.equal(linkCompleted, false);

  resolveGoogleLinkResponse({
    ok: true,
    status: 200,
    json: async function linkedProfile() {
      return { user_id: 'account-id', user_email: 'account@example.com' };
    },
  });
  const result = await linkPromise;

  assert.deepEqual(result, { action: 'google-link', status: 'updated' });
  assert.equal(linkCompleted, true);
  assert.equal(controller.state.status, 'authenticated');
  controller.destroy();
});

test('B061: Google linking rejects a missing credential before a request', async () => {
  resetEnvironment();
  const library = loadLibrary();
  const authConfig = createPasswordAccountAuthConfig();
  let accountRequestCount = 0;
  global.fetch = function rejectUnexpectedGoogleLink() {
    accountRequestCount += 1;
    return Promise.reject(new Error('Google link request must not start'));
  };
  const host = createStubNode({ supportsEvents: true, attributes: true });
  const controller = library.createAuthHeader(host, authConfig);
  controller.setAuthenticatedForTesting({
    user_id: 'account-id',
    user_email: 'account@example.com',
  });

  await assert.rejects(
    controller.startGoogleLink({}, 'google-link-nonce'),
    (error) => error.code === 'mpr-ui.auth.missing_credential',
  );
  assert.equal(accountRequestCount, 0);
  assert.equal(controller.state.status, 'authenticated');
  controller.destroy();
});

test('B061: sign-out rejects a Google link exchange that is still pending', async () => {
  resetEnvironment();
  const library = loadLibrary();
  const authConfig = createPasswordAccountAuthConfig();
  let resolveGoogleLinkResponse;
  global.fetch = function routeGoogleLinkSignOut(url) {
    if (String(url).endsWith('/auth/account/google/link')) {
      return new Promise((resolve) => {
        resolveGoogleLinkResponse = resolve;
      });
    }
    if (String(url).endsWith('/auth/logout')) {
      return Promise.resolve({ ok: true, status: 204 });
    }
    throw new Error('Unexpected request: ' + String(url));
  };
  const host = createStubNode({ supportsEvents: true, attributes: true });
  const controller = library.createAuthHeader(host, authConfig);
  controller.setAuthenticatedForTesting({
    user_id: 'account-id',
    user_email: 'account@example.com',
  });
  const linkPromise = controller.startGoogleLink(
    { credential: 'google-link-credential' },
    'google-link-nonce',
  );
  await flushAsync();

  await controller.signOut();
  resolveGoogleLinkResponse({
    ok: true,
    status: 200,
    json: async function linkedProfile() {
      return { user_id: 'account-id', user_email: 'account@example.com' };
    },
  });
  await assert.rejects(
    linkPromise,
    (error) => error.code === 'mpr-ui.auth.recovery_lifecycle_changed',
  );
  assert.equal(controller.state.status, 'unauthenticated');
  controller.destroy();
});

test('invitation completion uses its configured route and authenticates through the shared lifecycle', async () => {
  resetEnvironment();
  const library = loadLibrary();
  const config = createPasswordAccountAuthConfig({ tauthUrl: 'https://auth.example.test', tenantId: 'invited-tenant' });
  config.password.invitationCompletePath = '/auth/password/invitation-acceptances';
  const requests = [];
  global.fetch = async function acceptInvitation(url, options) {
    requests.push({ url, options });
    return { ok: true, status: 200, json: async () => ({ user_id: 'invited-id', user_email: 'invited@example.test' }) };
  };
  const host = attachHostApi(new global.HTMLElement(), new Map());
  const controller = library.createAuthHeader(host, config);
  const result = await controller.performPasswordAction('invitation-complete', { token: 'invite-secret', password: 'new-password-secret' });
  assert.deepEqual(result, { action: 'invitation-complete', status: 'authenticated' });
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, 'https://auth.example.test/auth/password/invitation-acceptances');
  assert.equal(requests[0].options.method, 'POST');
  assert.equal(requests[0].options.credentials, 'include');
  assert.equal(requests[0].options.headers['X-TAuth-Tenant'], 'invited-tenant');
  assert.deepEqual(JSON.parse(requests[0].options.body), { token: 'invite-secret', password: 'new-password-secret' });
  assert.equal(controller.state.profile.user_id, 'invited-id');
  assert.equal(controller.state.status, 'authenticated');
  assert.ok(host.__dispatchedEvents.some(event => event.type === 'mpr-ui:auth:authenticated'));
  assert.doesNotMatch(JSON.stringify(host.__dispatchedEvents), /invite-secret|new-password-secret/);
  controller.destroy();
});

test('invitation preview sends only the token and validates identity without auth events', async () => {
  resetEnvironment();
  const library = loadLibrary();
  const config = createPasswordAccountAuthConfig({ tauthUrl: 'https://auth.example.test', tenantId: 'invited-tenant' });
  config.password.invitationPreviewPath = '/auth/password/invitation-previews';
  const responses = [
    { email: 'invited@example.test' },
    { email: 'invited@example.test', unexpected: true },
    { email: 'not an email' },
  ];
  const requests = [];
  global.fetch = async function fetchPreview(url, options) {
    requests.push({ url, options });
    return { ok: true, status: 200, json: async () => responses.shift() };
  };
  const host = attachHostApi(new global.HTMLElement(), new Map());
  const controller = library.createAuthHeader(host, config);
  await flushAsync();
  const initialEventCount = host.__dispatchedEvents.length;
  assert.equal(await controller.previewPasswordInvitation('preview-secret'), 'invited@example.test');
  for (let attempt = 0; attempt < 2; attempt += 1) {
    await assert.rejects(controller.previewPasswordInvitation('preview-secret'), { code: 'mpr-ui.auth.password_invitation_preview_failed' });
  }
  assert.equal(requests.length, 3);
  for (const request of requests) {
    assert.equal(request.url, 'https://auth.example.test/auth/password/invitation-previews');
    assert.equal(request.options.method, 'POST');
    assert.equal(request.options.headers['X-TAuth-Tenant'], 'invited-tenant');
    assert.deepEqual(JSON.parse(request.options.body), { token: 'preview-secret' });
  }
  assert.equal(controller.state.status, 'unauthenticated');
  assert.equal(controller.state.profile, null);
  assert.equal(host.__dispatchedEvents.length, initialEventCount);
  controller.destroy();
});

test('invitation completion rejects absent configuration before any request', async () => {
  resetEnvironment();
  const library = loadLibrary();
  const config = createPasswordAccountAuthConfig();
  const options = library.createAuthOptions(config);
  assert.equal(Object.hasOwn(options.password, 'invitationCompletePath'), false);
  const requests = [];
  global.fetch = async function unexpectedRequest(url) { requests.push(url); throw new Error('unexpected request'); };
  const controller = library.createAuthHeader(createStubNode({ supportsEvents: true, attributes: true }), config);
  await assert.rejects(controller.performPasswordAction('invitation-complete', { token: 'invite-secret', password: 'new-password-secret' }), { code: 'mpr-ui.auth.config_value_required' });
  assert.deepEqual(requests, []);
  controller.destroy();
});

test('invitation config rejects invalid explicit paths at the runtime boundary', () => {
  resetEnvironment();
  const library = loadLibrary();
  for (const invitationCompletePath of ['', null, 'https://unsafe.example/accept', '//unsafe.example/accept']) {
    const config = createPasswordAccountAuthConfig();
    config.password.invitationCompletePath = invitationCompletePath;
    assert.throws(() => library.createAuthOptions(config), /auth.password.invitationCompletePath/);
  }
});

test('password recovery capability rejects non-booleans and disables shared reset actions', async () => {
  resetEnvironment();
  const library = loadLibrary();
  for (const resetEnabled of [null, 'true', 0]) {
    const config = createPasswordAccountAuthConfig();
    config.password.resetEnabled = resetEnabled;
    assert.throws(() => library.createAuthOptions(config), /auth\.password\.resetEnabled/);
  }
  const config = createPasswordAccountAuthConfig();
  config.password.resetEnabled = false;
  assert.equal(library.createAuthOptions(config).password.resetEnabled, false);
  const requests = [];
  global.fetch = async function unexpectedRequest(url) { requests.push(url); throw new Error('unexpected reset'); };
  const controller = library.createAuthHeader(createStubNode({ supportsEvents: true, attributes: true }), config);
  for (const action of ['reset-start', 'reset-complete']) {
    await assert.rejects(controller.performPasswordAction(action, { email: 'reader@example.test', token: 'reset-secret', password: 'new secret' }), { code: 'mpr-ui.auth.password_reset_disabled' });
  }
  assert.deepEqual(requests, []);
  controller.destroy();
});


test('invitation completion requires both token and password before contacting TAuth', async () => {
  resetEnvironment();
  const library = loadLibrary();
  const config = createPasswordAccountAuthConfig();
  config.password.invitationCompletePath = '/auth/password/invitation-acceptances';
  const requests = [];
  global.fetch = async function unexpectedRequest(url) { requests.push(url); throw new Error('unexpected request'); };
  const controller = library.createAuthHeader(createStubNode({ supportsEvents: true, attributes: true }), config);
  for (const scenario of [
    { request: { password: 'new-secret' }, code: 'mpr-ui.auth.challenge_required' },
    { request: { token: 'invitation-secret' }, code: 'mpr-ui.auth.password_required' },
  ]) {
    await assert.rejects(controller.performPasswordAction('invitation-complete', scenario.request), { code: scenario.code });
  }
  assert.deepEqual(requests, []);
  controller.destroy();
});

test('password action boundaries preserve every nonempty password exactly across account flows', async () => {
  const passwordCases = [' ', '\t', '\u00a0\u2003', 'x', ' e\u0301🔐é '];
  const actionCases = [
    { method: 'performPasswordAction', action: 'login', fields: [['password', 'password']], request: { email: 'exact@example.test' } },
    { method: 'performPasswordAction', action: 'signup', fields: [['password', 'password']], request: { displayName: 'Exact Reader', email: 'exact@example.test' } },
    { method: 'performPasswordAction', action: 'reset-complete', fields: [['password', 'password']], request: { token: 'exact-reset-token' } },
    { method: 'performPasswordAction', action: 'invitation-complete', fields: [['password', 'password']], request: { token: 'exact-invitation-token' } },
    { method: 'performAccountAction', action: 'password-link-start', fields: [['password', 'password']], request: { email: 'exact@example.test' } },
    { method: 'performAccountAction', action: 'password-change', fields: [['currentPassword', 'current_password'], ['newPassword', 'new_password']], request: {} },
  ];
  for (const scenario of actionCases) {
    for (const password of passwordCases) {
      resetEnvironment();
      const library = loadLibrary();
      const config = createPasswordAccountAuthConfig();
      config.password.invitationCompletePath = '/auth/password/invitation-acceptances';
      const requests = [];
      global.fetch = async function captureExactPassword(_url, options) {
        requests.push(JSON.parse(options.body));
        return { ok: true, status: 200, json: async () => ({ user_id: 'exact-account', user_email: 'exact@example.test' }) };
      };
      const controller = library.createAuthHeader(createStubNode({ supportsEvents: true, attributes: true }), config);
      controller.setAuthenticatedForTesting({ user_id: 'exact-account', user_email: 'exact@example.test' });
      const request = { ...scenario.request };
      for (const [key] of scenario.fields) request[key] = password;
      await controller[scenario.method](scenario.action, request);
      assert.equal(requests.length, 1, `${scenario.action}: one request`);
      for (const [, wireKey] of scenario.fields) {
        assert.equal(requests[0][wireKey], password, `${scenario.action}: ${wireKey} remains exact`);
      }
      controller.destroy();
    }
  }
});

test('password action boundaries reject empty or nonstring passwords and retain token and email validation', async () => {
  const actionCases = [
    { method: 'performPasswordAction', action: 'login', request: { email: 'exact@example.test' }, field: 'password', code: 'mpr-ui.auth.password_required' },
    { method: 'performPasswordAction', action: 'signup', request: { displayName: 'Exact Reader', email: 'exact@example.test' }, field: 'password', code: 'mpr-ui.auth.password_required' },
    { method: 'performPasswordAction', action: 'reset-complete', request: { token: 'reset-token' }, field: 'password', code: 'mpr-ui.auth.password_required' },
    { method: 'performPasswordAction', action: 'invitation-complete', request: { token: 'invitation-token' }, field: 'password', code: 'mpr-ui.auth.password_required' },
    { method: 'performAccountAction', action: 'password-link-start', request: { email: 'exact@example.test' }, field: 'password', code: 'mpr-ui.auth.password_required' },
    { method: 'performAccountAction', action: 'password-change', request: { newPassword: 'new-value' }, field: 'currentPassword', code: 'mpr-ui.auth.current_password_required' },
    { method: 'performAccountAction', action: 'password-change', request: { currentPassword: 'current-value' }, field: 'newPassword', code: 'mpr-ui.auth.new_password_required' },
  ];
  resetEnvironment();
  const library = loadLibrary();
  const config = createPasswordAccountAuthConfig();
  config.password.invitationCompletePath = '/auth/password/invitation-acceptances';
  const requests = [];
  global.fetch = async function unexpectedRequest(url) { requests.push(url); throw new Error('Unexpected password request'); };
  const controller = library.createAuthHeader(createStubNode({ supportsEvents: true, attributes: true }), config);
  controller.setAuthenticatedForTesting({ user_id: 'exact-account', user_email: 'exact@example.test' });
  for (const scenario of actionCases) {
    for (const value of ['', null, undefined, 0]) {
      await assert.rejects(controller[scenario.method](scenario.action, { ...scenario.request, [scenario.field]: value }), { code: scenario.code });
    }
  }
  for (const scenario of [
    { action: 'login', request: { email: ' \t ', password: 'x' }, code: 'mpr-ui.auth.email_required' },
    { action: 'invitation-complete', request: { token: ' \t ', password: 'x' }, code: 'mpr-ui.auth.challenge_required' },
  ]) {
    await assert.rejects(controller.performPasswordAction(scenario.action, scenario.request), { code: scenario.code });
  }
  assert.deepEqual(requests, []);
  controller.destroy();
});

test('signup sends an optional trimmed name and rejects a name that is not text', async () => {
  resetEnvironment();
  const library = loadLibrary();
  const requests = [];
  global.fetch = async function captureSignup(url, options) {
    requests.push({ path: new URL(String(url), 'https://auth.example.test').pathname, body: JSON.parse(options.body) });
    return { ok: true, status: 202, json: async () => ({ status: 'accepted', expires_unix: 12345 }) };
  };
  const controller = library.createAuthHeader(
    createStubNode({ supportsEvents: true, attributes: true }),
    createPasswordAccountAuthConfig(),
  );
  const credentials = { email: 'signup@example.test', password: 'signup-secret' };
  for (const displayName of [null, 0, {}]) {
    await assert.rejects(
      controller.performPasswordAction('signup', { ...credentials, displayName }),
      { code: 'mpr-ui.auth.display_name_invalid' },
    );
  }
  assert.deepEqual(requests, []);

  const nameCases = [
    { request: credentials, expectedName: '' },
    { request: { ...credentials, displayName: '' }, expectedName: '' },
    { request: { ...credentials, displayName: ' \t\u00a0' }, expectedName: '' },
    { request: { ...credentials, displayName: ' \u00a0Мария Anne O’Neil\t' }, expectedName: 'Мария Anne O’Neil' },
  ];
  for (const { request } of nameCases) {
    await controller.performPasswordAction('signup', request);
  }
  assert.deepEqual(requests, nameCases.map(({ expectedName }) => ({
    path: '/auth/password/signup', body: { ...credentials, display_name: expectedName, avatar_url: '' },
  })));
  controller.destroy();
});

test('the sign-up form marks only the name as optional in each locale', () => {
  for (const copy of [
    { locale: 'en', label: 'Your name (optional)' },
    { locale: 'ru', label: 'Ваше имя (необязательно)' },
    { locale: 'bg', label: 'Вашето име (по избор)' },
  ]) {
    resetEnvironment();
    const library = loadLibrary();
    const PasswordAuthElement = global.customElements.get('mpr-password-auth');
    const authConfig = createPasswordAccountAuthConfig();
    const element = attachChildTreeApi(attachHostApi(new PasswordAuthElement(), new Map()));
    element.ownerDocument = global.document;
    element.__authControllerOverride = {
      host: createStubNode({ supportsEvents: true }),
      state: { status: 'unauthenticated', profile: null, options: library.createAuthOptions(authConfig) },
      performPasswordAction() { throw new Error('Unexpected password action'); },
      performAccountAction() { throw new Error('Unexpected account action'); },
    };
    element.setAttribute('mode', 'signup');
    element.setAttribute('locale', copy.locale);
    element.setAttribute('auth-config', JSON.stringify(authConfig));
    element.connectedCallback();

    const nodes = walkStubTree(element);
    const inputs = nodes.filter((node) => node.tagName === 'INPUT');
    const nameInput = inputs.find((node) => node.name === 'displayName');
    const nameLabel = nodes.find((node) => node.tagName === 'LABEL' && node.children.includes(nameInput));
    assert.equal(nameLabel.children[0].textContent, copy.label);
    assert.equal(nameInput.autocomplete, 'name');
    assert.deepEqual(
      inputs.map((input) => [input.name, input.required]),
      [['displayName', false], ['email', true], ['password', true]],
    );
  }
});

const NAMED_ACCOUNT = Object.freeze({ user_id: 'named-account', user_email: 'reader@example.test', display: 'Account Reader' });

function createNameChangeAuthConfig() {
  const config = createPasswordAccountAuthConfig();
  config.account.profilePath = '/auth/account';
  return config;
}

test('name-change sends one profile update and applies the returned name', async () => {
  resetEnvironment();
  const library = loadLibrary();
  const requests = [];
  global.fetch = async function captureNameChange(url, options) {
    requests.push({ path: new URL(String(url), 'https://auth.example.test').pathname, method: options.method, keepalive: options.keepalive, body: JSON.parse(options.body) });
    return { ok: true, status: 200, json: async () => ({ ...NAMED_ACCOUNT, display: 'Мария O’Neil', state: 'active' }) };
  };
  const host = createStubNode({ supportsEvents: true, attributes: true });
  const controller = library.createAuthHeader(host, createNameChangeAuthConfig());
  const updates = [];
  host.addEventListener('mpr-ui:account:updated', (event) => updates.push(event.detail));
  controller.setAuthenticatedForTesting(NAMED_ACCOUNT);
  for (const displayName of [undefined, null, 0, '', ' \t\u00a0']) {
    await assert.rejects(
      controller.performAccountAction('name-change', { displayName }),
      { code: 'mpr-ui.account.display_name_required' },
    );
  }
  assert.deepEqual(requests, []);

  const result = await controller.performAccountAction('name-change', { displayName: ' Мария O’Neil\t' });
  assert.deepEqual(result, { action: 'name-change', status: 'updated' });
  assert.deepEqual(updates, [{ action: 'name-change', status: 'updated' }]);
  assert.deepEqual(requests, [{ path: '/auth/account', method: 'PATCH', keepalive: true, body: { display_name: 'Мария O’Neil' } }]);
  assert.equal(controller.state.profile.display, 'Мария O’Neil');
  controller.destroy();
});

test('name-change requires its configured profile path while other account actions do not', async () => {
  resetEnvironment();
  const library = loadLibrary();
  const requests = [];
  global.fetch = async function captureAccountAction(url, options) {
    requests.push({ path: new URL(String(url), 'https://auth.example.test').pathname, method: options.method });
    return { ok: true, status: 200, json: async () => ({ ...NAMED_ACCOUNT, state: 'active' }) };
  };
  const config = createPasswordAccountAuthConfig();
  const controller = library.createAuthHeader(createStubNode({ supportsEvents: true, attributes: true }), config);
  controller.setAuthenticatedForTesting(NAMED_ACCOUNT);
  await assert.rejects(
    controller.performAccountAction('name-change', { displayName: 'Reader' }),
    { code: 'mpr-ui.auth.config_value_required', message: 'auth.account.profilePath is required to change the account name' },
  );
  await controller.performAccountAction('password-change', { currentPassword: 'current', newPassword: 'replacement' });
  assert.deepEqual(requests, [{ path: '/auth/account/password/change', method: 'POST' }]);
  controller.destroy();

  const AccountPanelElement = global.customElements.get('mpr-account-panel');
  const panel = attachChildTreeApi(attachHostApi(new AccountPanelElement(), new Map()));
  panel.ownerDocument = global.document;
  panel.__authControllerOverride = {
    host: createStubNode({ supportsEvents: true }),
    state: { status: 'authenticated', profile: NAMED_ACCOUNT, options: library.createAuthOptions(config) },
  };
  panel.setAttribute('action', 'name-change');
  panel.setAttribute('auth-config', JSON.stringify(config));
  panel.connectedCallback();
  assert.equal(panel.getAttribute('data-mpr-account-panel-error'), 'mpr-ui.auth.config_value_required');

  assert.equal(library.createAuthOptions(createNameChangeAuthConfig()).account.profilePath, '/auth/account');
  for (const profilePath of ['', null, 'https://unsafe.example/account', '//unsafe.example/account']) {
    const invalidConfig = createNameChangeAuthConfig();
    invalidConfig.account.profilePath = profilePath;
    assert.throws(() => library.createAuthOptions(invalidConfig), /auth\.account\.profilePath/);
  }
});

test('an account action result applies only to the account that requested it', async () => {
  const otherAccount = { user_id: 'other-account', user_email: 'other@example.test', display: 'Other Reader' };
  const actionCases = [
    { action: 'name-change', request: { displayName: 'First Reader' } },
    { action: 'password-change', request: { currentPassword: 'current', newPassword: 'replacement' } },
  ];
  const accountCases = [
    { label: 'another user signs in on this page', nextProfile: otherAccount, returnedProfile: NAMED_ACCOUNT },
    { label: 'another tab replaced the session', nextProfile: NAMED_ACCOUNT, returnedProfile: otherAccount },
  ];
  for (const { action, request } of actionCases) {
    for (const { label, nextProfile, returnedProfile } of accountCases) {
      resetEnvironment();
      const library = loadLibrary();
      let completeRequest;
      global.fetch = () => new Promise((resolve) => {
        completeRequest = () => resolve({ ok: true, status: 200, json: async () => ({ ...returnedProfile, state: 'active' }) });
      });
      const host = createStubNode({ supportsEvents: true, attributes: true });
      const controller = library.createAuthHeader(host, createNameChangeAuthConfig());
      controller.setAuthenticatedForTesting(NAMED_ACCOUNT);
      const updates = [];
      host.addEventListener('mpr-ui:account:updated', (event) => updates.push(event.detail));
      const pendingAction = controller.performAccountAction(action, request);
      controller.setAuthenticatedForTesting(nextProfile);
      completeRequest();
      await assert.rejects(pendingAction, { code: 'mpr-ui.auth.recovery_lifecycle_changed' }, `${action}: ${label}`);
      assert.deepEqual(controller.state.profile, nextProfile, `${action}: ${label}`);
      assert.deepEqual(updates, []);
      controller.destroy();
    }
  }
});

/**
 * Mounts a name-change panel on a controller whose save results the test controls.
 * @param {import('node:test').TestContext} context
 * @param {{ profile?: object, locale?: string }} [settings]
 */
function mountNameEditor(context, settings = {}) {
  resetEnvironment();
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const library = loadLibrary();
  global.window = createWindowEventTargetStub();
  const authConfig = createNameChangeAuthConfig();
  const saves = [];
  const controller = {
    host: createStubNode({ supportsEvents: true }),
    state: { status: 'authenticated', profile: settings.profile || NAMED_ACCOUNT, options: library.createAuthOptions(authConfig) },
    performPasswordAction() { throw new Error('Unexpected password action'); },
    performAccountAction(action, request) {
      assert.equal(action, 'name-change');
      return new Promise((resolve, reject) => {
        saves.push({
          name: request.displayName,
          succeed() {
            signIn({ ...controller.state.profile, display: request.displayName });
            resolve({ action, status: 'updated' });
            return flushMicrotasks();
          },
          fail(code) {
            reject(Object.assign(new Error('Save failed'), { code }));
            return flushMicrotasks();
          },
        });
      });
    },
  };
  function signIn(profile) {
    controller.state.status = 'authenticated';
    controller.state.profile = profile;
    controller.host.dispatchEvent({ type: 'mpr-ui:auth:authenticated', detail: { profile } });
  }
  function signOut() {
    controller.state.status = 'unauthenticated';
    controller.state.profile = null;
    controller.host.dispatchEvent({ type: 'mpr-ui:auth:unauthenticated', detail: { profile: null } });
  }
  const AccountPanelElement = global.customElements.get('mpr-account-panel');
  const panel = attachChildTreeApi(attachHostApi(new AccountPanelElement(), new Map()));
  panel.ownerDocument = global.document;
  panel.__authControllerOverride = controller;
  panel.setAttribute('action', 'name-change');
  if (settings.locale) panel.setAttribute('locale', settings.locale);
  panel.setAttribute('auth-config', JSON.stringify(authConfig));
  panel.connectedCallback();
  const findNode = (tagName) => walkStubTree(panel).find((node) => node.tagName === tagName);
  return {
    panel,
    saves,
    signIn,
    signOut,
    findNode,
    leavePage: () => global.window.dispatchEvent({ type: 'pagehide' }),
    reconnect: () => global.window.dispatchEvent({ type: 'online' }),
    type(name) {
      const input = findNode('INPUT');
      input.value = name;
      input.dispatchEvent({ type: 'input' });
    },
    commit: () => findNode('INPUT').dispatchEvent({ type: 'change' }),
    pressEnter: () => findNode('FORM').dispatchEvent({ type: 'submit', preventDefault() {} }),
    pause: () => context.mock.timers.tick(1000),
    name: () => findNode('INPUT').value,
    message: () => walkStubTree(panel).find((node) => node.className === 'mpr-auth-form__status').textContent,
    status: () => panel.getAttribute('data-mpr-account-panel-status'),
    error: () => panel.getAttribute('data-mpr-account-panel-error'),
    savedNames: () => saves.map((save) => save.name),
    events: () => panel.__dispatchedEvents.map(({ type, detail }) => ({ type, detail })),
  };
}

async function flushMicrotasks() {
  for (let turn = 0; turn < 5; turn += 1) await Promise.resolve();
}

test('the name editor saves after a typing pause without a save button', async (context) => {
  for (const copy of [
    { locale: 'en', title: 'Change your name', label: 'Your name', ready: 'Changes are saved automatically.', saving: 'Saving…', saved: 'Saved.' },
    { locale: 'ru', title: 'Изменение имени', label: 'Ваше имя', ready: 'Изменения сохраняются автоматически.', saving: 'Сохраняем…', saved: 'Сохранено.' },
    { locale: 'bg', title: 'Промяна на името', label: 'Вашето име', ready: 'Промените се запазват автоматично.', saving: 'Запазване…', saved: 'Запазено.' },
  ]) {
    await context.test(copy.locale, async (localeContext) => {
      const editor = mountNameEditor(localeContext, { locale: copy.locale });
      assert.equal(editor.findNode('H2').textContent, copy.title);
      assert.equal(editor.findNode('LABEL').children[0].textContent, copy.label);
      assert.equal(editor.findNode('BUTTON'), undefined);
      assert.equal(editor.name(), 'Account Reader');
      assert.equal(editor.message(), copy.ready);

      editor.type('M');
      editor.type(' Maria ');
      assert.deepEqual(editor.savedNames(), []);
      editor.pause();
      assert.deepEqual(editor.savedNames(), ['Maria']);
      assert.equal(editor.status(), 'loading');
      assert.equal(editor.message(), copy.saving);
      assert.equal(editor.findNode('INPUT').disabled, false);

      await editor.saves[0].succeed();
      assert.equal(editor.status(), 'success');
      assert.equal(editor.message(), copy.saved);
      assert.equal(editor.name(), ' Maria ');
      editor.commit();
      editor.pause();
      assert.deepEqual(editor.savedNames(), ['Maria']);
      assert.deepEqual(editor.events(), [
        { type: 'mpr-ui:account-panel:submit', detail: { action: 'name-change' } },
        { type: 'mpr-ui:account-panel:status', detail: { action: 'name-change', status: 'success' } },
      ]);
    });
  }
});

test('the name editor saves at once when the user leaves the field or presses Enter', (context) => {
  const editor = mountNameEditor(context);
  editor.commit();
  editor.pressEnter();
  assert.deepEqual(editor.savedNames(), []);
  editor.type('Left Reader');
  editor.commit();
  editor.pause();
  assert.deepEqual(editor.savedNames(), ['Left Reader']);

  context.mock.timers.reset();
  const enterEditor = mountNameEditor(context);
  enterEditor.type('Entered Reader');
  enterEditor.pressEnter();
  enterEditor.pause();
  assert.deepEqual(enterEditor.savedNames(), ['Entered Reader']);
});

test('an account without a chosen name starts with an empty field and explains an empty edit', async (context) => {
  const editor = mountNameEditor(context, { profile: { ...NAMED_ACCOUNT, display: NAMED_ACCOUNT.user_email } });
  assert.equal(editor.name(), '');
  editor.commit();
  editor.pressEnter();
  assert.equal(editor.status(), 'ready');

  editor.type('Chosen Reader');
  editor.pause();
  await editor.saves[0].succeed();
  editor.type('  ');
  editor.pause();
  assert.deepEqual(editor.savedNames(), ['Chosen Reader']);
  assert.equal(editor.status(), 'error');
  assert.equal(editor.error(), 'mpr-ui.account.display_name_required');
  assert.equal(editor.message(), 'Enter a name of 1 to 200 characters.');
  editor.type('Chosen Reader');
  editor.pause();
  assert.equal(editor.status(), 'ready');
  assert.equal(editor.error(), null);
  assert.deepEqual(editor.savedNames(), ['Chosen Reader']);
});

test('the name editor keeps one save in flight and then saves the newest edit', async (context) => {
  const editor = mountNameEditor(context);
  editor.type('First');
  editor.pause();
  editor.type('Second');
  editor.pause();
  editor.type('Third');
  editor.commit();
  assert.deepEqual(editor.savedNames(), ['First']);
  await editor.saves[0].succeed();
  assert.equal(editor.name(), 'Third');
  assert.deepEqual(editor.savedNames(), ['First', 'Third']);
  assert.equal(editor.status(), 'loading');

  editor.type('Fourth');
  await editor.saves[1].fail('mpr-ui.account.name_change_failed');
  assert.deepEqual(editor.savedNames(), ['First', 'Third'], 'the open typing pause still owns the next save');
  editor.pause();
  assert.deepEqual(editor.savedNames(), ['First', 'Third', 'Fourth']);
});

test('a failed name save keeps the edit and recovers without another edit', async (context) => {
  const editor = mountNameEditor(context);
  editor.type('Retry Reader');
  editor.pause();
  await editor.saves[0].fail('mpr-ui.account.name_change_failed');
  assert.equal(editor.name(), 'Retry Reader');
  assert.equal(editor.error(), 'mpr-ui.account.name_change_failed');
  assert.equal(editor.message(), 'Couldn’t save your name. Press Enter to try again.');
  editor.pressEnter();
  await editor.saves[1].fail('mpr-ui.account.name_change_failed');
  editor.reconnect();
  await editor.saves[2].fail('mpr-ui.account.name_change_failed');
  editor.signOut();
  assert.equal(editor.status(), 'unauthenticated');
  editor.reconnect();
  assert.equal(editor.saves.length, 3);
  editor.signIn(NAMED_ACCOUNT);
  assert.equal(editor.name(), 'Retry Reader');
  await editor.saves[3].succeed();
  assert.deepEqual(editor.savedNames(), ['Retry Reader', 'Retry Reader', 'Retry Reader', 'Retry Reader']);
  assert.equal(editor.status(), 'success');
  editor.reconnect();
  assert.equal(editor.saves.length, 4);
});

test('a failed name edit does not replace a newer name of another form', async (context) => {
  for (const { label, moveOn } of [
    { label: 'on a profile event', moveOn() {} },
    { label: 'after a reconnection', moveOn: (editor) => editor.reconnect() },
    { label: 'when the panel shows another action', moveOn: (editor) => editor.panel.setAttribute('action', 'password-change') },
    { label: 'when the user leaves the page', moveOn: (editor) => editor.leavePage() },
  ]) {
    await context.test(label, async (caseContext) => {
      const editor = mountNameEditor(caseContext);
      editor.type('Older Edit');
      editor.pause();
      await editor.saves[0].fail('mpr-ui.account.name_change_failed');
      editor.signIn({ ...NAMED_ACCOUNT, display: 'Newer Name' });
      assert.equal(editor.name(), 'Older Edit');
      assert.equal(editor.message(), 'Couldn’t save your name. Press Enter to try again.');
      moveOn(editor);
      assert.deepEqual(editor.savedNames(), ['Older Edit']);
    });
  }
  const editor = mountNameEditor(context);
  editor.type('Older Edit');
  editor.pause();
  await editor.saves[0].fail('mpr-ui.account.name_change_failed');
  editor.signIn({ ...NAMED_ACCOUNT, display: 'Newer Name' });
  editor.pressEnter();
  assert.deepEqual(editor.savedNames(), ['Older Edit', 'Older Edit']);
});

test('a name that TAuth rejects is explained and is not repeated automatically', async (context) => {
  const editor = mountNameEditor(context);
  editor.type('Rejected Reader');
  editor.pause();
  await editor.saves[0].fail('invalid_display_name');
  assert.equal(editor.message(), 'Enter a name of 1 to 200 characters.');
  assert.equal(editor.error(), 'invalid_display_name');
  editor.reconnect();
  editor.signIn({ ...NAMED_ACCOUNT, expires: '2100-01-01T00:00:00Z' });
  assert.equal(editor.saves.length, 1);
  assert.equal(editor.name(), 'Rejected Reader');
});

test('a name restored during a failed save ends as the account name', async (context) => {
  for (const { code, savedNames } of [
    { code: 'mpr-ui.account.name_change_failed', savedNames: ['Uncertain Reader', NAMED_ACCOUNT.display] },
    { code: 'invalid_display_name', savedNames: ['Uncertain Reader'] },
  ]) {
    await context.test(code, async (codeContext) => {
      const editor = mountNameEditor(codeContext);
      editor.type('Uncertain Reader');
      editor.pause();
      editor.type(NAMED_ACCOUNT.display);
      editor.pause();
      await editor.saves[0].fail(code);
      assert.deepEqual(editor.savedNames(), savedNames);
      if (editor.saves[1]) await editor.saves[1].succeed();
      assert.equal(editor.error(), null);
      assert.equal(editor.name(), NAMED_ACCOUNT.display);
    });
  }
});

test('a profile update refreshes an unedited name and keeps an edited one', (context) => {
  const editor = mountNameEditor(context);
  editor.signIn({ ...NAMED_ACCOUNT, display: 'Updated Elsewhere' });
  assert.equal(editor.name(), 'Updated Elsewhere');
  editor.type('Local Edit');
  editor.signIn({ ...NAMED_ACCOUNT, display: 'Updated Again' });
  assert.equal(editor.name(), 'Local Edit');
  editor.pause();
  assert.deepEqual(editor.savedNames(), ['Local Edit']);
});

test('a name that another form changed can be changed back', (context) => {
  const editor = mountNameEditor(context);
  editor.type('Local Edit');
  editor.signIn({ ...NAMED_ACCOUNT, display: 'Updated Elsewhere' });
  editor.type(NAMED_ACCOUNT.display);
  editor.pause();
  assert.deepEqual(editor.savedNames(), [NAMED_ACCOUNT.display]);
});

test('a name edit never reaches another account', async (context) => {
  const otherAccount = { user_id: 'other-account', user_email: 'other@example.test', display: 'Other Reader' };
  const editor = mountNameEditor(context);
  editor.type('First Account Edit');
  editor.signIn(otherAccount);
  assert.equal(editor.name(), 'Other Reader');
  editor.pause();
  editor.reconnect();
  assert.deepEqual(editor.savedNames(), []);

  editor.type('Second Account Edit');
  editor.pause();
  editor.type('Second Account Newer Edit');
  editor.signIn(NAMED_ACCOUNT);
  await editor.saves[0].fail('mpr-ui.auth.recovery_lifecycle_changed');
  editor.pause();
  assert.deepEqual(editor.savedNames(), ['Second Account Edit']);
  assert.equal(editor.name(), 'Account Reader');
  assert.equal(editor.status(), 'ready');
});

test('a pending name edit survives a form update and is saved when the panel is removed', async (context) => {
  const editor = mountNameEditor(context);
  editor.type('Kept Reader');
  editor.panel.setAttribute('locale', 'ru');
  assert.equal(editor.name(), 'Kept Reader');
  editor.pause();
  editor.panel.setAttribute('locale', 'en');
  assert.equal(editor.status(), 'loading');
  assert.equal(editor.message(), 'Saving…');
  await editor.saves[0].succeed();
  assert.equal(editor.message(), 'Saved.');

  editor.type('Removed Reader');
  editor.panel.disconnectedCallback();
  assert.deepEqual(editor.savedNames(), ['Kept Reader', 'Removed Reader']);
  const eventCount = editor.events().length;
  await editor.saves[1].fail('mpr-ui.account.name_change_failed');
  editor.reconnect();
  editor.pause();
  assert.equal(editor.saves.length, 2);
  assert.equal(editor.events().length, eventCount);
});

test('a pending name edit is saved when the user leaves the page', async (context) => {
  const editor = mountNameEditor(context);
  editor.leavePage();
  assert.deepEqual(editor.savedNames(), []);
  editor.type('Closing Reader');
  editor.leavePage();
  editor.pause();
  assert.deepEqual(editor.savedNames(), ['Closing Reader']);
  await editor.saves[0].succeed();
  editor.type('');
  editor.leavePage();
  editor.leavePage();
  assert.deepEqual(editor.savedNames(), ['Closing Reader']);
  assert.equal(editor.events().filter(({ detail }) => detail.status === 'error').length, 1);
});

test('leaving the page sends the newest edit while another save runs', async (context) => {
  const editor = mountNameEditor(context);
  editor.type('Running Save');
  editor.pause();
  editor.leavePage();
  assert.deepEqual(editor.savedNames(), ['Running Save']);
  editor.type('Newest Edit');
  editor.leavePage();
  assert.deepEqual(editor.savedNames(), ['Running Save', 'Newest Edit']);
  await editor.saves[0].fail('mpr-ui.account.name_change_failed');
  assert.equal(editor.status(), 'loading');
  assert.equal(editor.error(), null);
  await editor.saves[1].succeed();
  assert.equal(editor.status(), 'success');
  assert.equal(editor.name(), 'Newest Edit');
  assert.equal(editor.saves.length, 2);
});

test('a save that a sign-out interrupts continues after the same user signs in', async (context) => {
  for (const { label, code, signsInFirst } of [
    { label: 'the save ends before the sign-in', code: 'mpr-ui.auth.recovery_lifecycle_changed', signsInFirst: false },
    { label: 'the save ends after the sign-in', code: 'mpr-ui.auth.recovery_lifecycle_changed', signsInFirst: true },
    { label: 'the save fails after the sign-in', code: 'mpr-ui.account.name_change_failed', signsInFirst: true },
  ]) {
    await context.test(label, async (caseContext) => {
      const editor = mountNameEditor(caseContext);
      editor.type('Interrupted Reader');
      editor.pause();
      editor.signOut();
      if (signsInFirst) editor.signIn(NAMED_ACCOUNT);
      await editor.saves[0].fail(code);
      if (!signsInFirst) editor.signIn(NAMED_ACCOUNT);
      assert.deepEqual(editor.savedNames(), ['Interrupted Reader', 'Interrupted Reader']);
      await editor.saves[1].succeed();
      assert.equal(editor.status(), 'success');
      assert.equal(editor.name(), 'Interrupted Reader');
    });
  }
});

test('a save for a session that another tab replaced is not repeated automatically', async (context) => {
  const editor = mountNameEditor(context);
  editor.type('Other Tab Reader');
  editor.pause();
  await editor.saves[0].fail('mpr-ui.auth.recovery_lifecycle_changed');
  editor.reconnect();
  editor.leavePage();
  assert.equal(editor.saves.length, 1);
  assert.equal(editor.message(), 'Couldn’t save your name. Press Enter to try again.');
});

test('a save rejected for a changed session continues after the same user signs in again', async (context) => {
  const editor = mountNameEditor(context);
  editor.type('Returning Reader');
  editor.pause();
  await editor.saves[0].fail('mpr-ui.auth.recovery_lifecycle_changed');
  editor.signOut();
  editor.signIn(NAMED_ACCOUNT);
  assert.deepEqual(editor.savedNames(), ['Returning Reader', 'Returning Reader']);
  await editor.saves[1].succeed();
  assert.equal(editor.status(), 'success');
});

test('an account without a name can drop a name that was not saved', async (context) => {
  const unnamedAccount = { ...NAMED_ACCOUNT, display: NAMED_ACCOUNT.user_email };
  const editor = mountNameEditor(context, { profile: unnamedAccount });
  editor.type('Dropped Reader');
  editor.pause();
  await editor.saves[0].fail('mpr-ui.account.name_change_failed');
  editor.type('');
  editor.pause();
  assert.equal(editor.status(), 'ready');
  assert.equal(editor.error(), null);
  editor.reconnect();
  assert.equal(editor.saves.length, 1);
  editor.signIn({ ...unnamedAccount, display: 'Dropped Reader' });
  assert.equal(editor.name(), 'Dropped Reader');
});

test('a name edit after another account action replaces an older waiting edit', async (context) => {
  const editor = mountNameEditor(context);
  editor.type('Running Save');
  editor.pause();
  editor.type('Waiting Edit');
  editor.panel.setAttribute('action', 'password-change');
  editor.panel.setAttribute('action', 'name-change');
  assert.equal(editor.name(), 'Waiting Edit');
  editor.type('Newest Edit');
  editor.pause();
  assert.deepEqual(editor.savedNames(), ['Running Save']);
  await editor.saves[0].succeed();
  await editor.saves[1].succeed();
  assert.deepEqual(editor.savedNames(), ['Running Save', 'Newest Edit']);
  assert.equal(editor.name(), 'Newest Edit');
});

test('a removed panel saves its newest edit after the running save ends', async (context) => {
  const editor = mountNameEditor(context);
  editor.type('Running Save');
  editor.pause();
  editor.type('Newest Edit');
  editor.panel.disconnectedCallback();
  assert.deepEqual(editor.savedNames(), ['Running Save']);
  await editor.saves[0].succeed();
  assert.deepEqual(editor.savedNames(), ['Running Save', 'Newest Edit']);
  await editor.saves[1].succeed();
  assert.equal(editor.saves.length, 2);
});

test('a save failure without a service code keeps a stable panel error', async (context) => {
  const editor = mountNameEditor(context);
  editor.type('Unreachable Reader');
  editor.pause();
  await editor.saves[0].fail(undefined);
  assert.equal(editor.error(), 'mpr-ui.account_panel.action_failed');
});

test('a different account action saves the pending name and then shows its own form', (context) => {
  const editor = mountNameEditor(context);
  editor.type('Switched Reader');
  editor.panel.setAttribute('action', 'password-change');
  assert.deepEqual(editor.savedNames(), ['Switched Reader']);
  assert.deepEqual(
    walkStubTree(editor.panel).filter((node) => node.tagName === 'INPUT').map((input) => input.name),
    ['currentPassword', 'newPassword'],
  );
});

test('a profile update for the same account keeps the input of every account form', async () => {
  resetEnvironment();
  const library = loadLibrary();
  const authConfig = createNameChangeAuthConfig();
  const host = createStubNode({ supportsEvents: true });
  const AccountPanelElement = global.customElements.get('mpr-account-panel');
  const panel = attachChildTreeApi(attachHostApi(new AccountPanelElement(), new Map()));
  panel.ownerDocument = global.document;
  panel.__authControllerOverride = {
    host,
    state: { status: 'authenticated', profile: NAMED_ACCOUNT, options: library.createAuthOptions(authConfig) },
  };
  panel.setAttribute('action', 'password-change');
  panel.setAttribute('auth-config', JSON.stringify(authConfig));
  panel.connectedCallback();
  const currentPassword = () => walkStubTree(panel).find((node) => node.name === 'currentPassword');
  currentPassword().value = 'typed-current-password';
  const signIn = (profile) => host.dispatchEvent({ type: 'mpr-ui:auth:authenticated', detail: { profile } });
  signIn({ ...NAMED_ACCOUNT, display: 'Renamed Reader' });
  assert.equal(currentPassword().value, 'typed-current-password');
  signIn({ ...NAMED_ACCOUNT, user_id: 'other-account' });
  assert.equal(currentPassword().value, '');
});

test('a disabled name editor shows the name without accepting input', (context) => {
  const editor = mountNameEditor(context);
  editor.panel.setAttribute('disabled', '');
  assert.equal(editor.findNode('INPUT').disabled, true);
  assert.equal(editor.name(), 'Account Reader');
});

test('password policy violations preserve their typed code and user-facing service message only', async () => {
  const fallback = "This password does not meet the application's requirements. Choose a different password.";
  for (const scenario of [
    { code: 'password_policy_violation', message: 'Use a tenant-approved password.', expected: 'Use a tenant-approved password.', hasServiceMessage: true },
    { code: 'password_policy_violation', expected: fallback },
    { code: 'password_policy_violation', message: ' \t ', expected: fallback },
    { code: 'password_policy_violation', message: 42, expected: fallback },
    { code: 'unrelated_error', message: 'Unrelated service message', expected: 'TAuth action failed' },
  ]) {
    resetEnvironment();
    const library = loadLibrary();
    const config = createPasswordAccountAuthConfig();
    config.password.invitationCompletePath = '/auth/password/invitation-acceptances';
    global.fetch = async function policyResponse() {
      return { ok: false, status: 422, json: async () => ({ error: scenario.code, message: scenario.message, details: { minimum_length: 12, require_character_mix: true } }) };
    };
    const controller = library.createAuthHeader(createStubNode({ supportsEvents: true, attributes: true }), config);
    await assert.rejects(controller.performPasswordAction('invitation-complete', { token: 'policy-invitation-token', password: ' ' }), error => {
      assert.equal(error.code, scenario.code);
      assert.equal(error.status, 422);
      assert.equal(error.message, scenario.expected);
      assert.equal(error.hasPasswordPolicyMessage, scenario.hasServiceMessage);
      assert.deepEqual(Object.keys(error).sort(), ['code', 'status']);
      return true;
    });
    controller.destroy();
  }
});
