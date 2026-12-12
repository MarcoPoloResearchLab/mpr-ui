# Word highlighting during narration

Import [the ES module](../reader-synchronization.mjs) directly. It runs offline in a browser or a mobile JavaScript runtime. Keep the [type declarations](../reader-synchronization.d.mts) next to it.

```js
import { createReaderSynchronization } from './reader-synchronization.mjs';

const reader = createReaderSynchronization({
  durationMs: 350,
  wordIds: ['word-1', 'word-2', 'word-3'],
  cues: [
    { startMs: 100, endMs: 140, wordIds: ['word-1', 'word-2'] },
    { startMs: 200, endMs: 300, wordIds: ['word-3'] },
  ],
});
```

For “Café, go Café!” the two occurrences of “Café” have different IDs. Keep punctuation, spaces and combining marks in the displayed text.
At 110 ms, highlight the first two words together. At 140 ms, clear both. At 200 ms, highlight only the last occurrence.

## Contract

Use a positive, finite duration and finite millisecond times. Fractional milliseconds are valid.
Supply a nonempty list of unique, nonblank string IDs in text order. Each cue must contain at least one ID.
The cue lists together must match the text list exactly.
Start each cue at or after zero and at or after the preceding end. End it after its start and within the duration.
The factory reports invalid fields with zero-based paths such as `cues[1].startMs`.
It copies the data once. Changes to the original arrays or cues cannot change the index.

| Operation | Result |
| --- | --- |
| `activeIndex(positionMs)` | Binary search for the cue with `startMs <= positionMs < endMs`. Returns `-1` during silence or outside the narration. |
| `nextBoundaryMs(positionMs)` | First start or end strictly after the position, or `null` after the last boundary. |
| `indexForToken(wordId)` | Cue index for this occurrence. An unknown ID throws. |
| `wordIdsForCue(index)` | Frozen list of all IDs for that cue. An invalid index throws. |

Both position queries require finite numbers. A seek uses the same search as playback, in either direction.
Applications own text and audio identity checks, playback, highlighting, layout and scrolling.

## Application adapters

The [executable examples](reader-adapters.mjs) show the two conversions and the application timer.

**Kamu.** Verify the publication schema, reader identity, display text digests, audio ID, duration, cue IDs and seconds unit in the application.
Pass the verified synchronization payload and display tokens to `kamuReader(publication, tokens)`.
It multiplies seconds by 1,000 and keeps every ID in each `token_ids` array.
Only word tokens contribute to the text sequence.

**TellTale.** Keep the paragraph cues for navigation and captions.
A paragraph from 0 to 350 ms could contain the two intervals above or three separate intervals with different gaps.
Its start and end give no evidence for either choice.
Use the Story Service's measured character alignment for the exact approved text and audio.
Map each occurrence to a half-open range of alignment entries. Include combining marks in the word.
A JavaScript string offset can differ from an entry index, for example after an emoji.

`tellTaleReader(text, alignment, words, durationMs)` illustrates the conversion.
For each verified range, take the first entry's start and the last entry's end.
The alignment must have one start time and one end time for each entry. Conversion errors name the entry and the word.
In the service, send these measured times with the corresponding text ranges.
For a recording with only paragraph times, keep paragraph navigation and leave individual words unmarked.

## Playback and seeking

A 250 ms status interval can miss the entire 100–140 ms cue.
Use the player's current position each time the application timer fires.
The delay in milliseconds is `Math.ceil((nextBoundaryMs - positionMs) / playbackRate)`.
At double speed the 40 ms cue lasts 20 ms on the timer.
A delayed callback can skip a word that has already finished. Always display the words at the current audio position.

```js
import { playbackHighlighter } from './docs/reader-adapters.mjs';

const highlighter = playbackHighlighter(
  () => ({
    reader,
    positionMs: audio.currentTime * 1000,
    playing: !audio.paused && !audio.ended && !audio.seeking && audio.readyState >= audio.HAVE_FUTURE_DATA,
    rate: audio.playbackRate,
  }),
  ids => {
    for (const span of paragraph.querySelectorAll('[data-word-id]')) {
      span.classList.toggle('active', ids.includes(span.dataset.wordId));
    }
  },
  window,
);
const events = ['playing', 'waiting', 'pause', 'seeking', 'seeked', 'ratechange', 'timeupdate', 'ended'];
for (const event of events) audio.addEventListener(event, highlighter.synchronize);
highlighter.synchronize();

function detach() {
  for (const event of events) audio.removeEventListener(event, highlighter.synchronize);
  highlighter.dispose();
  for (const span of paragraph.querySelectorAll('.active')) span.classList.remove('active');
}
```

Here `audio` is the player and `paragraph` contains one span per occurrence. Style the active class in the application.
Each synchronization cancels the old timer, reads the clock and selects the words again.
Pause retains the selection at the paused position.
While the player waits for data or plays at rate 0, the selection stays and no timer runs. The next `playing` or `ratechange` event starts the timer again.
A negative or nonfinite rate throws a `RangeError`.
Before changing sources, call `detach()`. Bind the new verified reader and player, then synchronize immediately.
On mobile, read the live player position on each callback and synchronize again when an asynchronous seek completes.

## Verify an offline snapshot

1. Select a reviewed MPR UI revision. In its root, run `shasum -a 256 reader-synchronization.mjs reader-synchronization.d.mts`.
2. Record the revision and the two trusted digests in the consuming repository. Save the two output lines as `reader-synchronization.sha256` next to the snapshot.
3. Copy both files byte for byte from that revision into the mobile source directory. From that directory run `shasum -a 256 -c reader-synchronization.sha256` before packaging.
4. Require `OK` for both files. If either check fails, stop the build and compare the selected revision with the recorded digests.
5. Import the local module and test playback offline. Repeat the review and verification when updating the snapshot.
