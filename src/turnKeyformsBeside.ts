import type { DocumentTurnKeyforms } from '@myriad-you/figure-player/contract'

// Keyed by the file object, held weakly: a file dropped by the page takes its keys with it.
const keyed = new WeakMap<Blob, DocumentTurnKeyforms>()

/** Remembers the keys that go with a decomposition file until it is imported. */
export function attachTurnKeyforms(file: Blob, keys: DocumentTurnKeyforms): void {
  keyed.set(file, keys)
}

/** The keys remembered for `file`, if any. */
export function turnKeyformsFor(file: Blob): DocumentTurnKeyforms | undefined {
  return keyed.get(file)
}
