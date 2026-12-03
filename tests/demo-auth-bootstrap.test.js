// @ts-check
'use strict';

const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const yaml = require('js-yaml');

const routeModule = join(__dirname, '..', 'demo', 'auth-constants.js');

async function loadRouteContract() {
  const source = readFileSync(routeModule);
  return import('data:text/javascript;base64,' + source.toString('base64'));
}

const ROUTE_CASES = [
  { query: '', view: 'providers', surface: 'header', challenge: null },
  { query: 'view=sign-in', view: 'sign-in', surface: 'header', challenge: null },
  { query: 'view=account&surface=standalone', view: 'account', surface: 'standalone', challenge: null },
  { query: 'auth_action=verify-email', view: 'sign-in', surface: 'header', challenge: 'verify-email' },
  { query: 'auth_action=reset-complete', view: 'sign-in', surface: 'header', challenge: 'reset-complete' },
  { query: 'view=sign-in&auth_action=password-link-verify', view: 'account', surface: 'header', challenge: 'password-link-verify' },
];

test('authentication routes choose the requested view and prioritize delivered challenges', async () => {
  const { readAuthDemoRoute } = await loadRouteContract();

  for (const { query, ...expected } of ROUTE_CASES) {
    assert.deepEqual(readAuthDemoRoute(new URLSearchParams(query)), expected, query);
  }
});

test('logout and view links preserve the chosen standalone placement on the canonical route', async () => {
  const { createAuthDemoLink } = await loadRouteContract();

  assert.equal(createAuthDemoLink('providers', 'standalone'), './tauth-demo.html');
  assert.equal(createAuthDemoLink('sign-in', 'header'), './tauth-demo.html?view=sign-in');
  assert.equal(createAuthDemoLink('sign-in', 'standalone'), './tauth-demo.html?view=sign-in&surface=standalone');
  assert.equal(createAuthDemoLink('account', 'standalone'), './tauth-demo.html?view=account&surface=standalone');
});

test('unknown route values fail at the demo boundary', async () => {
  const { readAuthDemoRoute } = await loadRouteContract();

  for (const query of ['view=diagnostics', 'surface=modal', 'auth_action=unknown']) {
    assert.throws(() => readAuthDemoRoute(new URLSearchParams(query)), /Unknown authentication example/, query);
  }
});

test('live authentication origins match the configured hosted and local services', async () => {
  const { LIVE_AUTH_ORIGINS } = await loadRouteContract();
  const config = yaml.load(readFileSync(join(__dirname, '..', 'demo', 'config-ui.yaml'), 'utf8'));
  const liveOrigins = config.environments
    .filter((environment) => environment.description !== 'Apple-only local profile')
    .flatMap((environment) => environment.origins);

  assert.deepEqual(LIVE_AUTH_ORIGINS, liveOrigins);
});
