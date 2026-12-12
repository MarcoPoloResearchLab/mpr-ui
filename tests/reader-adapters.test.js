// @ts-check
'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { input, tokens, positions } = require('./fixtures/reader-synchronization.json');
const examples = import('../docs/reader-adapters.mjs');

test('Kamu preserves all token IDs and converts measured seconds without rounding', async () => {
  const { kamuReader } = await examples;
  const publication = {
    durationSeconds: 0.35,
    cues: [
      { start: 0.0995, end: 0.14, token_ids: ['word-1', 'word-2'] },
      { start: 0.2, end: 0.3, token_ids: ['word-3'] },
    ],
  };
  const reader = kamuReader(publication, tokens);
  for (const [position, index] of positions) assert.equal(reader.activeIndex(position), index);
  assert.equal(reader.nextBoundaryMs(99), 99.5);
  assert.deepEqual(reader.wordIdsForCue(0), input.cues[0].wordIds);
  for (const [invalid, message] of [
    [{...publication, durationSeconds: '0.35'}, /^TypeError: durationSeconds must be finite seconds$/],
    [{...publication, cues: [{...publication.cues[0], end: null}]}, /^TypeError: cues\[0\]\.end must be finite seconds$/],
  ]) {
    assert.throws(() => kamuReader(JSON.parse(JSON.stringify(invalid)), tokens), message);
  }
});

test('TellTale selects repeated words by exact alignment entries, excluding punctuation', async () => {
  const { tellTaleReader } = await examples;
  const text = '📖 Go\u0301, Go\u0301!';
  const alignment = {
    characters: Array.from(text),
    starts: [0, 0.01, 0.1, 0.11, 0.13, 0.14, 0.15, 0.2, 0.25, 0.29, 0.3],
    ends: [0.01, 0.1, 0.11, 0.13, 0.14, 0.15, 0.2, 0.25, 0.29, 0.3, 0.35],
  };
  const words = [
    { id: 'first', start: 2, end: 5 },
    { id: 'second', start: 7, end: 10 },
  ];
  const reader = tellTaleReader(text, alignment, words, input.durationMs);
  for (const [position, index, next] of positions) {
    assert.equal(reader.activeIndex(position), index);
    assert.equal(reader.nextBoundaryMs(position), next);
  }
  assert.deepEqual(reader.wordIdsForCue(0), ['first']);
  assert.deepEqual(reader.wordIdsForCue(1), ['second']);
  assert.throws(() => tellTaleReader(text.normalize(), alignment, words, input.durationMs), /text/);
  for (const [invalidAlignment, invalidWords, message] of [
    [{...alignment, starts: alignment.starts.slice(1)}, words, /^Error: alignment\.starts must have one time per character$/],
    [{...alignment, ends: alignment.ends.slice(1)}, words, /^Error: alignment\.ends must have one time per character$/],
    [alignment, [{ id: 'past', start: 10, end: 12 }], /^TypeError: alignment\.ends\[11\] for words\[0\] must be finite seconds$/],
    [alignment, [{ id: 'before', start: -1, end: 1 }], /^TypeError: alignment\.starts\[-1\] for words\[0\] must be finite seconds$/],
  ]) {
    assert.throws(() => tellTaleReader(text, invalidAlignment, invalidWords, input.durationMs), message);
  }
});

test('the application timer follows the live clock between updates and across changes', async () => {
  const { createReaderSynchronization } = await import('../reader-synchronization.mjs');
  const { playbackHighlighter } = await examples;
  const reader = createReaderSynchronization(input);
  let clock = { reader, positionMs: 0, playing: true, rate: 1 };
  const pending = new Map();
  const selections = [];
  const timer = playbackHighlighter(() => clock, ids => selections.push(ids), {
    setTimeout(callback, delay) {
      pending.set(callback, delay);
      return callback;
    },
    clearTimeout(callback) { pending.delete(callback); },
  });
  function fire(delay, positionMs) {
    assert.equal(pending.size, 1);
    const [[callback, scheduledDelay]] = pending;
    assert.equal(scheduledDelay, delay);
    pending.delete(callback);
    clock = {...clock, positionMs};
    callback();
  }
  function update(changes) {
    clock = {...clock, ...changes};
    timer.synchronize();
  }
  timer.synchronize();
  fire(100, 100);
  fire(40, 140);
  fire(60, 200);
  assert.deepEqual(selections, [[], ['word-1', 'word-2'], [], ['word-3']]);
  update({positionMs: 250});
  update({positionMs: 110, playing: false});
  assert.deepEqual(selections.at(-1), ['word-1', 'word-2']);
  assert.equal(pending.size, 0);
  update({playing: true, positionMs: 120});
  assert.deepEqual(selections.at(-1), ['word-1', 'word-2']);
  assert.deepEqual([...pending.values()], [20]);
  update({rate: 2, positionMs: 130});
  assert.deepEqual(selections.at(-1), ['word-1', 'word-2']);
  fire(5, 225);
  assert.deepEqual(selections.at(-1), ['word-3']);
  const [stale] = pending.keys();
  const other = createReaderSynchronization({
    durationMs: 90, wordIds: ['other'], cues: [{startMs: 0, endMs: 90, wordIds: ['other']}],
  });
  update({reader: other, positionMs: 0});
  const count = selections.length;
  stale();
  assert.equal(selections.length, count);
  assert.deepEqual(selections.at(-1), ['other']);
  fire(45, 90);
  assert.deepEqual(selections.at(-1), []);
  assert.equal(pending.size, 0);
  update({positionMs: 10});
  const [afterDispose] = pending.keys();
  timer.dispose();
  assert.equal(pending.size, 0);
  afterDispose();
  assert.equal(pending.size, 0);
});

test('the application timer waits at a zero rate and rejects invalid rates before highlighting', async () => {
  const { createReaderSynchronization } = await import('../reader-synchronization.mjs');
  const { playbackHighlighter } = await examples;
  const reader = createReaderSynchronization(input);
  let clock = { reader, positionMs: 110, playing: true, rate: 0 };
  const delays = [];
  const selections = [];
  const timer = playbackHighlighter(() => clock, ids => selections.push(ids), {
    setTimeout(callback, delay) {
      delays.push(delay);
      return callback;
    },
    clearTimeout() {},
  });
  timer.synchronize();
  assert.deepEqual(selections, [['word-1', 'word-2']]);
  assert.deepEqual(delays, []);
  clock = {...clock, rate: 1};
  timer.synchronize();
  assert.deepEqual(delays, [30]);
  for (const [playing, rate] of [[true, -1], [true, NaN], [false, Infinity]]) {
    clock = {...clock, playing, rate};
    assert.throws(() => timer.synchronize(), /^RangeError: Expected a finite, nonnegative playback rate$/);
  }
  assert.equal(selections.length, 2);
  timer.dispose();
});
