// @ts-check
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

test('the overview features the direct workspace and links to the two other demos', () => {
  const overview = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');

  assert.match(overview, /<title>MPR UI<\/title>/);
  assert.match(overview, /data-demo-page="overview"/);
  assert.match(overview, /href="\.\/demo\/entity-workspace\.html"[^>]*>\s*Full workspace/);
  assert.match(overview, /href="\.\/demo\/components\.html"/);
  for (const component of ['mpr-workspace-layout', 'mpr-sidebar-nav', 'mpr-detail-drawer']) {
    assert.ok(overview.includes('<' + component));
  }
  assert.doesNotMatch(overview, /Studio briefing|Launch Queue/);
  assert.doesNotMatch(overview, /data-config-url|accounts\.google\.com\/gsi\/client/);
  assert.doesNotMatch(overview, /http-equiv="refresh"|window\.location\.(?:replace|href)/);
});
