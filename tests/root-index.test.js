'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

test('the overview features the direct workspace and links to the two other demos', () => {
  const overview = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');

  assert.match(overview, /<title>MPR UI<\/title>/);
  assert.match(overview, /data-demo-page="overview"/);
  assert.match(overview, /href="\.\/demo\/entity-workspace\.html"[^>]*>\s*Try the workspace/);
  assert.match(overview, /href="\.\/demo\/components\.html"/);
  assert.match(overview, /href="\.\/demo\/tauth-demo\.html"/);
  assert.doesNotMatch(overview, /data-config-url|accounts\.google\.com\/gsi\/client/);
  assert.doesNotMatch(overview, /http-equiv="refresh"|window\.location\.(?:replace|href)/);
});
