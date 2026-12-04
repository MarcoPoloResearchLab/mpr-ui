// @ts-check
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const yaml = require('js-yaml');
const packageJson = require('../package.json');

const repoRoot = join(__dirname, '..');
const readSource = (relativePath) => readFileSync(join(repoRoot, relativePath), 'utf8');
const sharedCss = readSource('mpr-ui.css');
const demoCss = readSource('demo/demo.css');
const entityWorkspaceCss = readSource('demo/entity-workspace.css');
const dockerCompose = readSource('docker-compose.yml');
const demoServer = readSource('scripts/serve-demo.mjs');

const DEMO_PAGES = Object.freeze([
  'index.html',
  'demo/components.html',
  'demo/entity-workspace.html',
  'demo/tauth-demo.html',
]);
const AUTH_PAGE = 'demo/tauth-demo.html';

test('the four demo pages declare the shared shell and base stylesheet', () => {
  for (const relativePath of DEMO_PAGES) {
    const html = readSource(relativePath);
    assert.match(html, /<body\b[^>]*\bdata-demo-page="/, relativePath);
    assert.match(html, /<header\b[^>]*\bdata-demo-header\b/, relativePath);
    assert.match(html, /<main\b[^>]*\bid="demo-main"/, relativePath);
    assert.match(html, /<footer\b[^>]*\bdata-demo-footer\b/, relativePath);
    assert.match(html, /<link\b[^>]*\bhref="[^"]*\/demo\.css"/, relativePath);
    assert.doesNotMatch(html, /bootstrap(?:\.min)?\.(?:css|js)/i, relativePath);
  }
});

test('only the authentication page declares runtime authentication config', () => {
  for (const relativePath of DEMO_PAGES) {
    const html = readSource(relativePath);
    if (relativePath === AUTH_PAGE) {
      assert.match(html, /data-config-url="\.\/config-ui\.yaml"/, relativePath);
      assert.doesNotMatch(html, /<script\b[^>]*\bsrc="\/tauth\.js"/, relativePath);
      continue;
    }
    assert.doesNotMatch(html, /data-config-url=|mpr-ui-config\.js|accounts\.google\.com\/gsi/, relativePath);
  }
});

test('local demo preview uses the no-store demo server', () => {
  assert.equal(packageJson.scripts['demo:serve'], 'node scripts/serve-demo.mjs');
  assert.match(demoServer, /const CACHE_CONTROL_VALUE = 'no-store, no-cache, must-revalidate, max-age=0';/);
  assert.match(demoServer, /response\.setHeader\('Cache-Control', CACHE_CONTROL_VALUE\);/);
  assert.match(demoServer, /const DEFAULT_PORT = 4177;/);
});

test('make exposes the complete local demo lifecycle', () => {
  const makeArguments = ['--no-builtin-rules', '--dry-run'];
  const executionOptions = Object.freeze({ cwd: repoRoot, encoding: 'utf8' });
  const upOutput = execFileSync('make', [...makeArguments, 'up'], executionOptions);
  const downOutput = execFileSync('make', [...makeArguments, 'down'], executionOptions);

  assert.match(upOutput, /^\.\/up\.sh$/m);
  assert.match(downOutput, /^\.\/down\.sh$/m);
});

test('auth provider chooser icon-row CSS is compact and declarative', () => {
  assert.match(sharedCss, /mpr-auth-provider-chooser\[variant='icon-row'\]/);
  assert.match(sharedCss, /grid-auto-columns: calc\(2\.25rem \* var\(--mpr-auth-provider-scale, 1\)\)/);
  assert.match(sharedCss, /inline-size: calc\(2\.25rem \* var\(--mpr-auth-provider-scale, 1\)\)/);
  assert.match(sharedCss, /block-size: calc\(2\.25rem \* var\(--mpr-auth-provider-scale, 1\)\)/);
  assert.doesNotMatch(sharedCss, /mpr-auth-provider-chooser__action--email[\s\S]*border-style/);
});

test('sticky layout helpers live inside the components', () => {
  for (const stylesheet of [sharedCss, demoCss]) {
    assert.doesNotMatch(stylesheet, /#site-header[^{]*\{|\.demo-footer-slot[^{]*\{/i);
  }
});

test('demo stylesheet applies one compact MPR visual contract', () => {
  assert.match(demoCss, /--demo-canvas: #0f1114;/);
  assert.match(demoCss, /--demo-control-radius: 6px;/);
  assert.doesNotMatch(demoCss, /linear-gradient|radial-gradient/);
  assert.doesNotMatch(entityWorkspaceCss, /linear-gradient|radial-gradient|backdrop-filter/);
});

test('Docker serves the four demo pages and proxies the auth routes', () => {
  const composeConfig = yaml.load(dockerCompose);
  const frontendVolumes = composeConfig.services.frontend.volumes;
  const htmlPaths = frontendVolumes
    .filter((mount) => /^\.\/(?:index\.html|demo\/[^/]+\.html):/.test(mount))
    .map((mount) => mount.split(':')[0].slice(2));
  assert.deepEqual(htmlPaths.sort(), [...DEMO_PAGES].sort());
  assert.match(dockerCompose, /- \.\/index\.html:\/app\/www\/index\.html:ro/);
  assert.match(dockerCompose, /GHTTP_SERVE_PORT:\s+"8000"/);
  assert.match(dockerCompose, /- "4443:8000"/);
  assert.match(dockerCompose, /GHTTP_SERVE_DIRECTORY:\s+"\/app\/www"/);
  assert.match(dockerCompose, /GHTTP_SERVE_PROXIES:\s+"\/auth=http:\/\/tauth:8080"/);
  assert.match(dockerCompose, /GHTTP_SERVE_RESPONSE_HEADERS:\s+"\/=Cache-Control:no-store"/);
  assert.doesNotMatch(dockerCompose, /GHTTP_SERVE_TLS_|\/certs\//);
});

test('component gallery showcases each general component', () => {
  const galleryHtml = readSource('demo/components.html');
  for (const tagName of [
    'mpr-header',
    'mpr-footer',
    'mpr-dropdown',
    'mpr-theme-toggle',
    'mpr-settings',
    'mpr-sites',
    'mpr-legal-document',
    'mpr-band',
    'mpr-card',
  ]) {
    assert.match(galleryHtml, new RegExp('<' + tagName + '\\b', 'i'), tagName);
  }
});

test('authentication demonstrates the password modes, account actions, and safe diagnostics', () => {
  const html = readSource(AUTH_PAGE);
  for (const component of ['mpr-password-auth', 'mpr-account-panel', 'mpr-auth-diagnostics']) {
    assert.match(html, new RegExp('<' + component + '\\b[^>]*\\bauth-target="#demo-auth-owner"', 'i'));
  }
  for (const mode of ['login', 'signup', 'verify-email', 'reset-start', 'reset-complete']) {
    assert.match(html, new RegExp('<option\\b[^>]*\\bvalue="' + mode + '"', 'i'), mode);
  }
  for (const action of [
    'password-change',
    'password-link-start',
    'password-link-verify',
    'google-link',
    'unlink',
    'disable',
  ]) {
    assert.match(html, new RegExp('<option\\b[^>]*\\bvalue="' + action + '"', 'i'), action);
  }
});
