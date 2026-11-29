import type { SpeechAccentAnchor, SpeechProsodyTimeline, TextProsodyInput } from '../speech/prosody'
import { MAX_AUDIO_PROSODY_ACCENTS } from '../speech/prosody'

/** Marks that close a clause, in Latin and CJK text. */
const CLAUSE_END = /[,.!?;:…、。！，：；？]/u
/** Accents closer than this become one. */
const MIN_ACCENT_GAP_MS = 360
const ACCENT_INTENSITY = 0.7

/**
 * One accent per clause of the text, on the audio that says it: a clause is the
 * text up to a punctuation mark that closes it (or the end), and its accent falls
 * at its middle character. With `place` (where each text offset is said, in
 * seconds) the accent lands where that character is spoken; without it, at the
 * character's share of the audio's length. Accents closer than 360 ms keep the
 * first. Text with no clause gives no accents; the audio's own accents are not used.
 */
export function alignTextProsody(
  input: TextProsodyInput,
  audio: SpeechProsodyTimeline,
  place?: ((textOffset: number) => number) | null,
): SpeechProsodyTimeline {
  const durationMs = audio.durationMs
  if (!Number.isFinite(durationMs) || durationMs <= 0) return { durationMs: 0, accents: [] }
  const text = input.text
  const accents: SpeechAccentAnchor[] = []
  let clauseStart = 0
  for (let offset = 0; offset <= text.length; offset += 1) {
    const ends = offset === text.length || CLAUSE_END.test(text[offset]!)
    if (!ends) continue
    if (text.slice(clauseStart, offset).trim()) {
      const textOffset = Math.floor((clauseStart + offset) / 2)
      const at = place ? place(textOffset) * 1_000 : (textOffset / Math.max(1, text.length)) * durationMs
      const offsetMs = Math.round(Math.max(0, Math.min(durationMs, Number.isFinite(at) ? at : 0)))
      const previous = accents.at(-1)
      if (!previous || offsetMs - previous.offsetMs >= MIN_ACCENT_GAP_MS) {
        accents.push({ textOffset, offsetMs, intensity: ACCENT_INTENSITY })
      }
    }
    clauseStart = offset + 1
  }
  return { durationMs, accents: accents.slice(0, MAX_AUDIO_PROSODY_ACCENTS) }
}
