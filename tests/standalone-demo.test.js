// @ts-check
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { existsSync, readFileSync } = require('node:fs');
const { join } = require('node:path');

const demoDir = join(__dirname, '..', 'demo');
const html = readFileSync(join(demoDir, 'tauth-demo.html'), 'utf8');

test('the shared Authentication page keeps each alternative owner inert until selected', () => {
  for (const [surface, element] of [['header', 'mpr-header'], ['standalone', 'mpr-login-button']]) {
    const template = new RegExp('<template id="auth-owner-' + surface + '">([\\s\\S]*?)</template>').exec(html);
    assert.ok(template, surface);
    const owner = new RegExp(
      '<' + element + '\\b[^>]*id="demo-auth-owner"[^>]*data-config-url="\\./config-ui\\.yaml"',
    );
    assert.match(template[1], owner);
  }
  assert.equal(existsSync(join(demoDir, 'standalone.html')), false);
  assert.equal(existsSync(join(demoDir, 'auth-provider-chooser.html')), false);
});
