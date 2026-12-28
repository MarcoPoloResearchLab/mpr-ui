// @ts-check
'use strict';

const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fixture = require('../demo/entity-workspace.json');

async function loadLibrary() {
  const source = readFileSync(join(__dirname, '../demo/video-library.js'));
  return import('data:text/javascript;base64,' + source.toString('base64'));
}

test('the overview and workspace resolve the same playlist, video and loaded pages', async () => {
  const { readLibrary, readLocation, workspaceLink } = await loadLibrary();
  const library = readLibrary(fixture);
  for (const [query, playlist, video, pages] of [
    ['', 'launch-queue', 'launch-briefing', 1],
    ['playlist=field-notes', 'field-notes', 'field-notes-01', 1],
    ['playlist=launch-queue&video=launch-trailer-cut', 'launch-queue', 'launch-trailer-cut', 2],
  ]) {
    const result = readLocation(library, new URLSearchParams(query));
    assert.equal(result.playlist.id, playlist);
    assert.equal(result.video.id, video);
    assert.equal(result.pages, pages);
    const link = workspaceLink('https://demo.test/demo/entity-workspace.html', playlist, video);
    assert.deepEqual(readLocation(library, new URL(link).searchParams), result);
  }
  for (const query of ['playlist=invalid', 'playlist=live-cuts&video=launch-briefing', 'video=unknown']) {
    assert.throws(() => readLocation(library, new URLSearchParams(query)), /playlist|video/i);
  }
});

test('the library rejects inconsistent sample data before rendering', async () => {
  const { readLibrary } = await loadLibrary();
  for (const change of [
    data => { data.defaults.playlistId = 'missing'; },
    data => { data.playlists[0].videoCount++; },
    data => { data.sections = []; },
    data => { data.videosByPlaylistId['launch-queue'][0].items[0].meta = 'invalid'; },
    data => { data.playlists[0].sectionKey = 'missing'; },
    data => { data.videosByPlaylistId['launch-queue'][0].items[0].tags = null; },
  ]) {
    const copy = structuredClone(fixture);
    change(copy);
    assert.throws(() => readLibrary(copy));
  }
});

test('search covers only loaded videos and tracks hidden selections', async () => {
  const { readLibrary, videoList } = await loadLibrary();
  const playlist = readLibrary(fixture).playlists[0];
  for (const [pages, query, count, hidden] of [
    [1, '', 3, 0], [1, '  CAPTION WALKTHROUGH  ', 1, 1], [1, 'Trailer cut', 0, 1],
    [2, 'Trailer cut', 1, 1], [2, 'thumbnail swap', 0, 1], [2, 'briefing', 1, 0],
  ]) {
    const result = videoList(playlist, pages, query, ['launch-briefing']);
    assert.equal(result.videos.length, count);
    assert.equal(result.hiddenCount, hidden);
    assert.equal(result.loadedCount, pages * 3);
  }
  assert.equal(playlist.pages[0][0].duration, '7:21');
  assert.equal(playlist.pages[0][0].date, 'Mar 8, 2026');
  assert.equal(playlist.pages[0][0].dateLabel, 'Published');
});

test('the site pins source links to the published release and rejects invalid markers', async () => {
  const source = readFileSync(join(__dirname, '../demo/constants.js'));
  const { releaseSource } = await import('data:text/javascript;base64,' + source.toString('base64'));
  assert.match(releaseSource({ schema_version: 2, version: 'v4.3.22' }), /blob\/v4\.3\.22\/$/);
  for (const version of ['master', '../secret', 'v1.2.3/other']) {
    assert.throws(() => releaseSource({ schema_version: 2, version }));
  }
});
