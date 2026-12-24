/** One half-open interval in milliseconds. Each ID names one occurrence in the text. */
export interface ReaderCue {
  readonly startMs: number;
  readonly endMs: number;
  readonly wordIds: readonly string[];
}

export interface ReaderSynchronizationInput {
  readonly durationMs: number;
  readonly wordIds: readonly string[];
  readonly cues: readonly ReaderCue[];
}

export interface ReaderSynchronization {
  /** Throws if the word ID is absent. */
  readonly indexForToken: (wordId: string) => number;
  /** Returns -1 during silence. Throws for a nonfinite position. */
  readonly activeIndex: (positionMs: number) => number;
  /** Throws for an invalid cue index. */
  readonly wordIdsForCue: (index: number) => readonly string[];
  /** Returns the first boundary strictly after the position, or null. Throws for a nonfinite position. */
  readonly nextBoundaryMs: (positionMs: number) => number | null;
}

/** Validate the entire narration and build an immutable index. Throws with the path of the first invalid field. */
export function createReaderSynchronization(input: ReaderSynchronizationInput): ReaderSynchronization;
