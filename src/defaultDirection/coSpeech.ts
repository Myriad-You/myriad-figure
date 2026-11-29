import type { CoSpeechDirector, SpokenText } from '../figureDirection'
import type { BehaviorPlan } from '../motion/behavior'
import type { SpeechProsodyPlan } from '../speech/prosody'
import { estimateAutoSpeechDurationMs } from '../speech/textTiming'

/**
 * Speech with only the accents a spoken line's prosody brings, as the page aligns
 * it to the audio (with this package's alignTextProsody: one accent per clause, at
 * the moment the audio says it), and nothing else: streamed text predicts no
 * accents (only how long it lasts), the server's phrases are not used, and no
 * gestures are played. The accents give her the brow and head beats the speech
 * expression makes of them.
 */
export class AudioAccentDirector implements CoSpeechDirector {
  predict(spoken: Readonly<SpokenText>): SpeechProsodyPlan {
    return {
      utteranceId: spoken.utteranceId,
      startedAtMs: spoken.startedAtMs,
      durationMs: estimateAutoSpeechDurationMs(spoken.text, spoken.locale),
      accents: [],
    }
  }

  direct(): void {}

  cancel(): void {}

  reset(): void {}

  refine(base: SpeechProsodyPlan): { prosody: SpeechProsodyPlan, phrases: number } {
    return { prosody: base, phrases: 0 }
  }

  upcomingText(): string {
    return ''
  }

  behaviorPlan(prosody: SpeechProsodyPlan): BehaviorPlan {
    return { id: `speech:${prosody.utteranceId}`, originMs: prosody.startedAtMs, pegs: [], behaviors: [] }
  }
}
