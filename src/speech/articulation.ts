export type SpeechViseme =
  'rest' | 'closed' | 'open' | 'wide' | 'round' | 'narrow'

export interface SpeechArticulation {
  energy: number | null
  viseme: SpeechViseme
  amount: number
  /**
   * How far this vowel opens against its shape's usual opening (a u is a
   * smaller round than an o, an i a flatter spread than an e). Default 1.
   * The driver does not close the jaw for a round or a wide one yet (speechDriver.ts).
   */
  openness?: number
}
