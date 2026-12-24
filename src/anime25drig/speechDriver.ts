import type { Anime25DDriver } from '@myriad-you/figure-player'
import type { SpeechArticulation } from '../speech/articulation'

type EnergyDriverPatch = Pick<
  Anime25DDriver,
  | 'jaw'
  | 'mouthWide'
  | 'mouthRound'
  | 'mouthNarrow'
  | 'mouthSeal'
  | 'talking'
>
/** Keep preview speech disabled so the player never combines it with an unrelated random mouth. */
export function speechEnergyDriverPatch(
  energy: number | null,
): EnergyDriverPatch {
  return {
    jaw: energy == null ? 0 : clamp01(energy),
    mouthWide: 0,
    mouthRound: 0,
    mouthNarrow: 0,
    mouthSeal: 0,
    talking: false,
  }
}

export function speechArticulationDriverPatch(
  articulation: SpeechArticulation,
): EnergyDriverPatch {
  const amount = clamp01(articulation.amount)
  const openness =
    articulation.viseme === 'closed' || articulation.viseme === 'rest'
      ? 0
      : articulation.viseme === 'wide'
        ? 0.54
        : articulation.viseme === 'round'
          ? 0.64
          : articulation.viseme === 'narrow'
            ? 0.34
            : 0.78
  // A u keeps an o's jaw and an i an e's, whatever the text gives them of their own: the figure shapes the lips only as
  // far as the jaw opens, so a round or a spread mouth that opens less is drawn as wide as shut lips, a slit for either.
  const shaped = articulation.viseme === 'round' || articulation.viseme === 'wide'
  const vowel = shaped ? undefined : articulation.openness
  const opening = vowel !== undefined && Number.isFinite(vowel) ? Math.max(0, Math.min(1.2, vowel)) : 1
  return {
    jaw: openness * amount * opening,
    mouthWide: articulation.viseme === 'wide' ? amount : 0,
    mouthRound: articulation.viseme === 'round' ? amount : 0,
    mouthNarrow: articulation.viseme === 'narrow' ? amount : 0,
    mouthSeal: articulation.viseme === 'closed' ? amount : 0,
    talking: false,
  }
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, finiteOrZero(value)))
}

function finiteOrZero(value: number): number {
  return Number.isFinite(value) ? value : 0
}
