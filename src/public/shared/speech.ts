// What `./speech` holds whatever direction the figure is built with: the mechanism's names, which take none.
// src/public/speech.ts is this and the names it wires to DEFAULT_DIRECTION.

export type { SpeechProsodyPlan, SpeechProsodyTimeline, TextProsodyInput } from '../../speech/prosody'
export { speechProsodyTimeline } from '../../speech/prosody'
export type { MeropeSpeechEventDetail, MeropeSpeechSource, SpeechUtteranceInput } from '../../speech/speechEvents'
export { dispatchMeropeSpeech, dispatchMeropeSpeechUtterance, MEROPE_SPEECH_EVENT, meropeSpeechEventDetail } from '../../speech/speechEvents'
export { estimateAutoSpeechDurationMs } from '../../speech/textTiming'
export type { TextVisemeCue } from '../../speech/textVisemes'
export { compileTextVisemes } from '../../speech/textVisemes'
export type { VisemeSpan } from '../../speech/visemeTimeline'
export { alignVisemeTimeline, alignVisemeTimelineToAudio, articulationOnAudio, audioVoicing, textTimeOnAudio, VISEME_SILENCE_ENERGY, visemeAmount, visemeAt } from '../../speech/visemeTimeline'
