// @ts-check
import { createReaderSynchronization } from '../reader-synchronization.mjs';

const MS_PER_SECOND = 1000;
/** @type {readonly ('starts' | 'ends')[]} */
const ALIGNMENT_TIME_FIELDS = Object.freeze(['starts', 'ends']);

/** @param {number} seconds @param {string} path */
function milliseconds(seconds, path) {
  if (!Number.isFinite(seconds)) throw new TypeError(`${path} must be finite seconds`);
  return seconds * MS_PER_SECOND;
}

/**
 * Use the verified Kamu publication and the word order from its display text.
 * @param {{durationSeconds:number, cues:{start:number, end:number, token_ids:string[]}[]}} publication
 * @param {{kind:string, token_id:string}[]} tokens
 */
export function kamuReader(publication, tokens) {
  return createReaderSynchronization({
    durationMs: milliseconds(publication.durationSeconds, 'durationSeconds'),
    wordIds: tokens.filter(token => token.kind === 'word').map(token => token.token_id),
    cues: publication.cues.map((cue, index) => ({
      startMs: milliseconds(cue.start, `cues[${index}].start`),
      endMs: milliseconds(cue.end, `cues[${index}].end`),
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
  for (const field of ALIGNMENT_TIME_FIELDS) {
    if (alignment[field].length !== alignment.characters.length) {
      throw new Error(`alignment.${field} must have one time per character`);
    }
  }
  return createReaderSynchronization({
    durationMs,
    wordIds: words.map(word => word.id),
    cues: words.map((word, index) => ({
      startMs: milliseconds(alignment.starts[word.start], `alignment.starts[${word.start}] for words[${index}]`),
      endMs: milliseconds(alignment.ends[word.end - 1], `alignment.ends[${word.end - 1}] for words[${index}]`),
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
    if (!Number.isFinite(rate) || rate < 0) throw new RangeError('Expected a finite, nonnegative playback rate');
    const index = reader.activeIndex(positionMs);
    highlight(index === -1 ? [] : reader.wordIdsForCue(index));
    const next = reader.nextBoundaryMs(positionMs);
    if (!playing || rate === 0 || next === null) return;
    const current = generation;
    pending = timers.setTimeout(() => {
      if (generation === current) synchronize();
    }, Math.ceil((next - positionMs) / rate));
  }

  return { synchronize, dispose: cancel };
}
