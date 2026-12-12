// @ts-check
import { createReaderSynchronization } from '../reader-synchronization.mjs';

const MS_PER_SECOND = 1000;

/** @param {number} seconds */
function milliseconds(seconds) {
  if (!Number.isFinite(seconds)) throw new TypeError('Expected finite seconds');
  return seconds * MS_PER_SECOND;
}

/**
 * Use the verified Kamu publication and the word order from its display text.
 * @param {{durationSeconds:number, cues:{start:number, end:number, token_ids:string[]}[]}} publication
 * @param {{kind:string, token_id:string}[]} tokens
 */
export function kamuReader(publication, tokens) {
  return createReaderSynchronization({
    durationMs: milliseconds(publication.durationSeconds),
    wordIds: tokens.filter(token => token.kind === 'word').map(token => token.token_id),
    cues: publication.cues.map(cue => ({
      startMs: milliseconds(cue.start),
      endMs: milliseconds(cue.end),
      wordIds: cue.token_ids,
    })),
  });
}

/**
 * Model TellTale's service conversion with verified alignment-entry ranges [start, end).
 * @param {string} text
 * @param {{characters:string[], starts:number[], ends:number[]}} alignment
 * @param {{id:string, start:number, end:number}[]} words
 * @param {number} durationMs
 */
export function tellTaleReader(text, alignment, words, durationMs) {
  if (alignment.characters.join('') !== text) throw new Error('Alignment differs from Story text');
  return createReaderSynchronization({
    durationMs,
    wordIds: words.map(word => word.id),
    cues: words.map(word => ({
      startMs: milliseconds(alignment.starts[word.start]),
      endMs: milliseconds(alignment.ends[word.end - 1]),
      wordIds: [word.id],
    })),
  });
}

/** @typedef {import('../reader-synchronization.mjs').ReaderSynchronization} Reader */
/**
 * Application example. Call synchronize after each playback or source change.
 * @template Handle
 * @param {() => {reader:Reader, positionMs:number, playing:boolean, rate:number}} readClock
 * @param {(wordIds:readonly string[]) => void} highlight
 * @param {{setTimeout:(callback:()=>void, delay:number)=>Handle, clearTimeout:(handle:Handle)=>void}} timers
 */
export function playbackHighlighter(readClock, highlight, timers) {
  /** @type {Handle | undefined} */
  let pending;
  let generation = 0;

  function cancel() {
    generation += 1;
    if (pending !== undefined) timers.clearTimeout(pending);
    pending = undefined;
  }

  function synchronize() {
    cancel();
    const { reader, positionMs, playing, rate } = readClock();
    const index = reader.activeIndex(positionMs);
    highlight(index === -1 ? [] : reader.wordIdsForCue(index));
    const next = reader.nextBoundaryMs(positionMs);
    if (!playing || next === null) return;
    if (!Number.isFinite(rate) || rate <= 0) throw new RangeError('Expected a positive playback rate');
    const current = generation;
    pending = timers.setTimeout(() => {
      if (generation === current) synchronize();
    }, Math.ceil((next - positionMs) / rate));
  }

  return { synchronize, dispose: cancel };
}
