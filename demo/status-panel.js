// @ts-check

import { AUTH_DEMO_EVENT, AUTH_DEMO_TEXT } from './auth-constants.js';

const STATUS_LABELS = Object.freeze({
  unauthenticated: AUTH_DEMO_TEXT.signedOut,
  authenticated: AUTH_DEMO_TEXT.signedIn,
  authenticating: AUTH_DEMO_TEXT.authenticating,
  bootstrapping: AUTH_DEMO_TEXT.connecting,
  error: AUTH_DEMO_TEXT.authError,
});

/**
 * Mirrors the owning surface's session status.
 * @param {Element} owner
 * @param {Element} host
 */
export function bindAuthStatus(owner, host) {
  function renderStatus() {
    const status = owner.getAttribute('data-mpr-auth-status');
    if (status) host.textContent = STATUS_LABELS[status];
  }

  owner.addEventListener(AUTH_DEMO_EVENT.STATUS_CHANGED, renderStatus);
  renderStatus();
}
