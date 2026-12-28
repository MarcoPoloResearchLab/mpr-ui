// @ts-check

export const AUTH_VIEW = Object.freeze({
  PROVIDERS: 'providers',
  SIGN_IN: 'sign-in',
  ACCOUNT: 'account',
});

export const AUTH_SURFACE = Object.freeze({
  HEADER: 'header',
  STANDALONE: 'standalone',
});

const AUTH_QUERY = Object.freeze({
  VIEW: 'view',
  SURFACE: 'surface',
  CHALLENGE: 'auth_action',
});

const CHALLENGE_VIEWS = Object.freeze({
  'verify-email': AUTH_VIEW.SIGN_IN,
  'reset-complete': AUTH_VIEW.SIGN_IN,
  'password-link-verify': AUTH_VIEW.ACCOUNT,
});

/** Password actions that create a session when they succeed. */
export const SESSION_PASSWORD_MODES = Object.freeze(['login', 'verify-email', 'reset-complete']);

const AUTH_DEMO_PATH = './tauth-demo.html';

export const AUTH_DEMO_ASSET = Object.freeze({
  BUNDLE: '../mpr-ui.js',
  CONFIG_LOADER: '../mpr-ui-config.js',
});

export const AUTH_DEMO_EVENT = Object.freeze({
  STATUS_CHANGED: 'mpr-ui:auth:status-change',
  PASSWORD_STATUS: 'mpr-ui:password-auth:status',
  PASSWORD_MODE_CHANGED: 'mpr-ui:password-auth:mode-change',
  USER_MENU_ITEM: 'mpr-user:menu-item',
});

export const AUTH_DEMO_TEXT = Object.freeze({
  startupError: 'The authentication example failed to load.',
  signIn: 'Sign in',
  emailFlows: 'Email flows',
  providers: 'Back to providers',
  session: 'Back to session',
  account: 'Account',
  signedIn: 'Signed in',
  signedOut: 'Signed out',
  connecting: 'Connecting to TAuth…',
  authenticating: 'Signing in…',
  authError: 'TAuth reported an authentication error.',
  settings: 'Settings',
});

/**
 * Selects the view and owner before the active example is mounted.
 * @param {URLSearchParams} searchParameters
 */
export function readAuthDemoRoute(searchParameters) {
  const challenge = searchParameters.get(AUTH_QUERY.CHALLENGE);
  const requestedView = searchParameters.get(AUTH_QUERY.VIEW);
  const surface = searchParameters.get(AUTH_QUERY.SURFACE) ?? AUTH_SURFACE.HEADER;
  if (surface !== AUTH_SURFACE.HEADER && surface !== AUTH_SURFACE.STANDALONE) {
    throw new Error('Unknown authentication example surface');
  }
  if (challenge !== null) {
    if (!Object.prototype.hasOwnProperty.call(CHALLENGE_VIEWS, challenge)) {
      throw new Error('Unknown authentication example challenge');
    }
    return { view: CHALLENGE_VIEWS[challenge], surface, challenge };
  }
  const view = requestedView ?? AUTH_VIEW.PROVIDERS;
  if (!Object.values(AUTH_VIEW).some((supportedView) => supportedView === view)) {
    throw new Error('Unknown authentication example view');
  }
  return { view, surface, challenge };
}

/**
 * Returns a link within the single Authentication page.
 * @param {string} view
 * @param {string} surface
 */
export function createAuthDemoLink(view, surface) {
  if (view === AUTH_VIEW.PROVIDERS) return AUTH_DEMO_PATH;
  const parameters = new URLSearchParams([[AUTH_QUERY.VIEW, view]]);
  if (surface === AUTH_SURFACE.STANDALONE) parameters.set(AUTH_QUERY.SURFACE, surface);
  return AUTH_DEMO_PATH + '?' + parameters;
}
