// @ts-check
'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { input, positions } = require('./fixtures/reader-synchronization.json');
const readerModule = import('../reader-synchronization.mjs');

test('a seek selects every word of the active cue without browser globals', async () => {
  assert.equal(typeof globalThis.window, 'undefined');
  assert.equal(typeof globalThis.document, 'undefined');
  const { createReaderSynchronization } = await readerModule;
  const reader = createReaderSynchronization(input);
  for (const [position, index, next] of positions) {
    assert.equal(reader.activeIndex(position), index);
    assert.equal(reader.nextBoundaryMs(position), next);
    if (index !== -1) assert.deepEqual(reader.wordIdsForCue(index), input.cues[index].wordIds);
  }
  assert.deepEqual(input.wordIds.map(id => reader.indexForToken(id)), [0, 0, 1]);
});

test('a shared boundary belongs to the later cue, including fractional milliseconds', async () => {
  const { createReaderSynchronization } = await readerModule;
  const cues = [{...input.cues[0], startMs: 0, endMs: 100.25}, {...input.cues[1], startMs: 100.25}];
  const reader = createReaderSynchronization({...input, cues, durationMs: 300});
  for (const [position, index, next] of [
    [-1, -1, 0], [0, 0, 100.25], [100.24, 0, 100.25],
    [100.25, 1, 300], [300, -1, null], [310, -1, null],
  ]) {
    assert.equal(reader.activeIndex(position), index);
    assert.equal(reader.nextBoundaryMs(position), next);
  }
});

test('the index owns an immutable snapshot of times and word occurrences', async () => {
  const { createReaderSynchronization } = await readerModule;
  const source = structuredClone(input);
  const reader = createReaderSynchronization(source);
  source.wordIds.reverse();
  source.cues[0].wordIds[0] = 'other';
  source.cues[0].startMs = 0;
  source.cues[0].endMs = 900;
  source.cues.length = 0;
  assert.equal(reader.activeIndex(99), -1);
  assert.equal(reader.nextBoundaryMs(100), 140);
  assert.equal(reader.indexForToken('word-1'), 0);
  assert.deepEqual(reader.wordIdsForCue(0), input.cues[0].wordIds);
  assert.ok(Object.isFrozen(reader));
  assert.ok(Object.isFrozen(reader.wordIdsForCue(0)));
  assert.throws(() => reader.indexForToken('missing'), /wordId/);
  for (const index of [-1, 0.5, 2, NaN]) assert.throws(() => reader.wordIdsForCue(index), /index/);
  for (const position of [NaN, Infinity, -Infinity]) {
    assert.throws(() => reader.activeIndex(position), /positionMs/);
    assert.throws(() => reader.nextBoundaryMs(position), /positionMs/);
  }
});

test('invalid timing and word coverage errors name the offending field and cue', async () => {
  const { createReaderSynchronization } = await readerModule;
  const [first, second] = input.cues;
  const [firstId, secondId, thirdId] = input.wordIds;
  const changeSecond = fields => ({ ...input, cues: [first, {...second, ...fields}] });
  for (const [invalid, field] of [
    [null, 'input'], [[], 'input'], [{}, 'durationMs'],
    ...[0, -1, NaN, Infinity, '350'].map(durationMs => [{...input, durationMs}, 'durationMs']),
    [{...input, wordIds: []}, 'wordIds'], [{...input, wordIds: null}, 'wordIds'],
    ...[' ', 1, firstId, undefined].map(id => [{...input, wordIds: [firstId, id, thirdId]}, 'wordIds[1]']),
    [{...input, wordIds: [firstId, , thirdId]}, 'wordIds[1]'],
    [{...input, cues: []}, 'cues'], [{...input, cues: null}, 'cues'],
    [{...input, cues: [null]}, 'cues[0]'], [{...input, cues: Array(1)}, 'cues[0]'],
    [{...input, cues: [{...first, startMs: -1}]}, 'cues[0].startMs'],
    ...[NaN, Infinity, 139, '200'].map(startMs => [changeSecond({startMs}), 'cues[1].startMs']),
    ...[NaN, Infinity, 199, 200, 351].map(endMs => [changeSecond({endMs}), 'cues[1].endMs']),
    ...[null, [], undefined].map(wordIds => [changeSecond({wordIds}), 'cues[1].wordIds']),
    ...[[firstId], ['unknown'], Array(1)].map(wordIds => [changeSecond({wordIds}), 'cues[1].wordIds[0]']),
    [changeSecond({wordIds: [thirdId, 'extra']}), 'cues[1].wordIds[1]'],
    [{...input, cues: [{...first, wordIds: [secondId, firstId]}, second]}, 'cues[0].wordIds[0]'],
    [{...input, cues: [first]}, 'wordIds[2]'],
  ]) {
    assert.throws(() => createReaderSynchronization(/** @type {typeof input} */ (invalid)), error =>
      error instanceof Error && error.message.includes(String(field)), String(field));
  }
});
