// @ts-check
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const yaml = require('js-yaml');

const demoDir = join(__dirname, '..', 'demo');
const html = readFileSync(join(demoDir, 'tauth-demo.html'), 'utf8');
const settings = yaml.load(readFileSync(join(demoDir, 'config-ui.yaml'), 'utf8'));

test('the authentication page starts with its local module and inert live templates', () => {
  assert.match(html, /<script type="module" src="\.\/tauth-demo\.js"/);
  assert.match(html, /<script[^>]*type="application\/json"[^>]*data-mpr-ui-bundle-src="\.\.\/mpr-ui\.js"/);
  assert.match(html, /<link[^>]+href="\.\.\/mpr-ui\.css"/);
  assert.match(html, /<template\s+id="auth-live-template"/);
  assert.doesNotMatch(html, /<script[^>]*\ssrc="[^"]*(?:mpr-ui\.js|mpr-ui-config\.js|tauth\.js|accounts\.google\.com)/);
});

test('F007: live tabs make each established password and account operation selectable', () => {
  const signIn = html.match(/<template id="auth-sign-in-template">([\s\S]*?)<\/template>/);
  const account = html.match(/<template id="auth-account-template">([\s\S]*?)<\/template>/);
  assert.ok(signIn);
  assert.ok(account);

  const getOptions = (template) => Array.from(
    template.matchAll(/<option value="([^"]+)"/g), (match) => match[1],
  );
  assert.deepEqual(getOptions(signIn[1]), ['login', 'signup', 'verify-email', 'reset-start', 'reset-complete']);
  assert.deepEqual(getOptions(account[1]), [
    'name-change',
    'password-change',
    'password-link-start',
    'password-link-verify',
    'google-link',
    'unlink',
    'disable',
  ]);
  assert.match(signIn[1], /<mpr-password-auth\b[^>]*auth-target="#demo-auth-owner"/);
  assert.match(account[1], /<mpr-account-panel\b[^>]*auth-target="#demo-auth-owner"/);
  assert.match(html, /<mpr-auth-diagnostics\b[^>]*auth-target="#demo-auth-owner"/);
  assert.doesNotMatch(html, /\bdisplay-challenge-token\b/);
});

test('every account configuration of the demo supports name editing', () => {
  const accountPaths = settings.environments.map((environment) => environment.auth.account).filter(Boolean);
  assert.ok(accountPaths.length > 0);
  for (const account of accountPaths) {
    assert.equal(account.profilePath, '/auth/account');
  }
});

test('enabled Apple configurations return to the active Authentication URL', () => {
  const appleProfiles = settings.environments
    .map((environment) => environment.auth.providers.apple)
    .filter((apple) => apple.enabled);

  assert.ok(appleProfiles.length > 0);
  for (const apple of appleProfiles) {
    assert.equal(apple.returnTo, 'current-url');
  }
});
