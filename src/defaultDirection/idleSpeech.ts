import type { Anime25DDriver } from '@myriad-you/figure-player'

type SpeechOwnedDriver = Pick<Anime25DDriver, 'eyeSmile' | 'lipCurve' | 'jaw' | 'talking'>

/**
 * The page's refresh of her resting mouth while she is not speaking: closed and
 * still, a slight smile above a middling mood and none below it. Nothing while she
 * speaks, so a refresh never takes the mouth from speech.
 */
export function idleSpeechDriverPatch(mood: number, speechActive: boolean): Partial<SpeechOwnedDriver> {
  if (speechActive) return {}
  return { talking: false, jaw: 0, lipCurve: mood > 60 ? 0.1 : 0, eyeSmile: 0 }
}
