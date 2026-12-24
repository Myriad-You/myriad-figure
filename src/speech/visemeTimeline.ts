import type { SpeechArticulation, SpeechViseme } from './articulation'
import type { TextVisemeCue } from './textVisemes'
import { visualSpeechPauseSeconds } from './textTiming'

/** Loudness is not a mouth shape. */
export interface VisemeSpan {
  viseme: SpeechViseme
  endsAt: number
  emphasis: boolean
  /** The text's opening for this vowel against its shape's usual one (TextVisemeCue). Default 1. */
  openness?: number
}

/**
 * The mouth `seconds` into audio laid out as `spans`, at loudness `energy`:
 * loudness opens it, the text gives its shape and how far that vowel opens.
 * Without a text to go by, loudness only opens and closes it: loudness is not
 * a mouth shape (a loud syllable is not a wide one).
 */
export function articulationOnAudio(
  spans: readonly VisemeSpan[],
  seconds: number,
  loudness: number,
): SpeechArticulation {
  // Audio that is not a number is heard as silence.
  const energy = Number.isFinite(loudness) ? Math.max(0, Math.min(1, loudness)) : 0
  if (energy < VISEME_SILENCE_ENERGY) return { energy, viseme: 'rest', amount: 0 }
  const span = visemeAt(spans, seconds)
  if (!span) return { energy, viseme: 'open', amount: energy }
  return {
    energy,
    viseme: span.viseme,
    amount: visemeAmount(energy, span.emphasis),
    ...(span.openness !== undefined ? { openness: span.openness } : {}),
  }
}

export const VISEME_SILENCE_ENERGY = 0.06

export function alignVisemeTimeline(
  cues: readonly TextVisemeCue[],
  audioDurationSeconds: number,
): VisemeSpan[] {
  if (!Number.isFinite(audioDurationSeconds) || audioDurationSeconds <= 0) {
    return []
  }
  let nominal = 0
  for (const cue of cues) {
    if (Number.isFinite(cue.duration) && cue.duration > 0) nominal += cue.duration
  }
  if (nominal <= 0) return []
  const scale = audioDurationSeconds / nominal
  const spans: VisemeSpan[] = []
  let cursor = 0
  for (const cue of cues) {
    if (!Number.isFinite(cue.duration) || cue.duration <= 0) continue
    cursor += cue.duration * scale
    spans.push(spanOf(cue, cursor))
  }
  return spans
}

export function visemeAt(
  spans: readonly VisemeSpan[],
  seconds: number,
): VisemeSpan | null {
  if (!spans.length || !Number.isFinite(seconds) || seconds < 0) return null
  for (const span of spans) {
    if (seconds < span.endsAt) return span
  }
  return spans.at(-1) ?? null
}

export function visemeAmount(energy: number, emphasis: boolean): number {
  const amount = emphasis ? energy * 1.18 : energy
  return Math.max(0, Math.min(1, amount))
}

/** Where an utterance's audio is voiced, and where it pauses within (seconds). */
export interface AudioVoicing {
  voiceStart: number
  voiceEnd: number
  pauses: readonly (readonly [number, number])[]
}

/** Loudness is judged over this long. */
const FRAME_SECONDS = 0.01
/** A quiet stretch at least this long is a pause, not the gap within a word. */
const MIN_PAUSE_SECONDS = 0.12
/** A text rest at least this long is a pause to be placed (punctuation), not a gap. */
const TEXT_PAUSE_SECONDS = 0.1
/** What an unplaced pause costs, in shares of the stretch it is placed in. */
const SKIP_COST = 0.15

/** Voiced start and end, and the pauses between, from the decoded samples. */
export function audioVoicing(samples: Float32Array, sampleRate: number): AudioVoicing | null {
  const step = Math.max(1, Math.round(sampleRate * FRAME_SECONDS))
  const frames: number[] = []
  for (let start = 0; start < samples.length; start += step) {
    let sum = 0
    const end = Math.min(samples.length, start + step)
    for (let i = start; i < end; i += 1) sum += samples[i]! * samples[i]!
    frames.push(Math.sqrt(sum / Math.max(1, end - start)))
  }
  if (frames.length === 0) return null
  const loud = [...frames].sort((a, b) => a - b)[Math.floor(frames.length * 0.9)]!
  const quiet = Math.max(0.004, loud * 0.12)
  const voiced = frames.map((rms) => rms > quiet)
  const first = voiced.indexOf(true)
  const last = voiced.lastIndexOf(true)
  if (first < 0) return null
  const pauses: [number, number][] = []
  let run = -1
  for (let i = first; i <= last + 1; i += 1) {
    if (i <= last && !voiced[i]) {
      if (run < 0) run = i
    } else if (run >= 0) {
      if ((i - run) * FRAME_SECONDS >= MIN_PAUSE_SECONDS) pauses.push([run * FRAME_SECONDS, i * FRAME_SECONDS])
      run = -1
    }
  }
  return { voiceStart: first * FRAME_SECONDS, voiceEnd: (last + 1) * FRAME_SECONDS, pauses }
}

/**
 * The text's mouth shapes laid on the audio as it was spoken: the mouth
 * starts with the voice, stops with it, and the text's pauses (its commas
 * and full stops) fall in the audio's own pauses, in order, and then each っ
 * between two sounds in one of those left over, since it is a silence too; between those anchors
 * the shapes are spread evenly. Without voicing, spread over all.
 */
export function alignVisemeTimelineToAudio(
  cues: readonly TextVisemeCue[],
  audioDurationSeconds: number,
  voicing: AudioVoicing | null,
): VisemeSpan[] {
  if (!voicing || !(voicing.voiceEnd > voicing.voiceStart)) return alignVisemeTimeline(cues, audioDurationSeconds)
  const kept = cues.filter((cue) => Number.isFinite(cue.duration) && cue.duration > 0)
  // The full stop a text ends on comes after the voice; no pause within it is that one.
  while (kept.at(-1)?.viseme === 'rest') kept.pop()
  const nominal = kept.reduce((sum, cue) => sum + cue.duration, 0)
  if (nominal <= 0) return []
  // The text's own pauses, where they fall in its nominal time.
  const textPauses: [number, number][] = []
  const textStops: [number, number][] = []
  let at = 0
  for (const [i, cue] of kept.entries()) {
    const end = at + cue.duration
    if (cue.viseme === 'rest' && cue.duration >= TEXT_PAUSE_SECONDS) textPauses.push([at, end])
    // っっ is one silence. One without a sound on either side is not between two: the voice starts or ends there, or pauses.
    if (cue.stop && !kept[i - 1]?.stop) {
      let last = i
      let stopEnd = end
      while (kept[last + 1]?.stop) stopEnd += kept[last += 1]!.duration
      const sounds = [kept[i - 1], kept[last + 1]].every((beside) => beside && beside.viseme !== 'rest')
      if (sounds) textStops.push([at, stopEnd])
    }
    at = end
  }
  const whole: Anchor[] = [[0, voicing.voiceStart], [nominal, Math.min(audioDurationSeconds, voicing.voiceEnd)]]
  const anchors = anchorPauses(anchorPauses(whole, textPauses, voicing.pauses), textStops, voicing.pauses)
  const place = (time: number): number => {
    for (let i = 1; i < anchors.length; i += 1) {
      const [n0, a0] = anchors[i - 1]!
      const [n1, a1] = anchors[i]!
      if (time <= n1) return n1 > n0 ? a0 + ((time - n0) / (n1 - n0)) * (a1 - a0) : a1
    }
    return anchors.at(-1)![1]
  }
  const spans: VisemeSpan[] = []
  if (voicing.voiceStart > 0.03) spans.push({ viseme: 'rest', endsAt: voicing.voiceStart, emphasis: false })
  let cursor = 0
  for (const cue of kept) {
    cursor += cue.duration
    spans.push(spanOf(cue, place(cursor)))
  }
  return spans
}

/** A place in the text's nominal time, and where in the audio it is said. */
type Anchor = [text: number, audio: number]

/** `anchors` with the text's pauses put in the audio's, each within the stretch between two anchors it falls in. */
function anchorPauses(
  anchors: readonly Anchor[],
  text: readonly (readonly [number, number])[],
  audio: readonly (readonly [number, number])[],
): Anchor[] {
  const placed: Anchor[] = [anchors[0]!]
  for (let i = 1; i < anchors.length; i += 1) {
    const [n0, a0] = anchors[i - 1]!
    const [n1, a1] = anchors[i]!
    const inText = text.filter(([from, to]) => from >= n0 && to <= n1)
    const inAudio = audio.filter(([from, to]) => from >= a0 && to <= a1)
    const share = (pause: readonly [number, number], from: number, to: number) => ((pause[0] + pause[1]) / 2 - from) / (to - from)
    // A stretch that is a pause already placed has nothing left to place in it.
    if (n1 > n0 && a1 > a0 && !audio.some(([from, to]) => from === a0 && to === a1)) {
      for (const [t, a] of matchInOrder(inText.map((pause) => share(pause, n0, n1)), inAudio.map((pause) => share(pause, a0, a1)))) {
        placed.push([inText[t]![0], inAudio[a]![0]], [inText[t]![1], inAudio[a]![1]])
      }
    }
    placed.push([n1, a1])
  }
  return placed
}

function spanOf(cue: TextVisemeCue, endsAt: number): VisemeSpan {
  const span: VisemeSpan = { viseme: cue.viseme, endsAt, emphasis: cue.emphasis }
  if (cue.openness !== undefined && cue.openness !== 1) span.openness = cue.openness
  return span
}

/** Pairs of (text, audio) pause indices, in order, as close in place as can be. */
function matchInOrder(text: readonly number[], audio: readonly number[]): [number, number][] {
  const rows = text.length + 1
  const cols = audio.length + 1
  const cost: number[][] = Array.from({ length: rows }, () => Array.from({ length: cols }, () => 0))
  for (let i = 1; i < rows; i += 1) cost[i]![0] = i * SKIP_COST
  for (let j = 1; j < cols; j += 1) cost[0]![j] = j * SKIP_COST
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      cost[i]![j] = Math.min(
        cost[i - 1]![j - 1]! + Math.abs(text[i - 1]! - audio[j - 1]!),
        cost[i - 1]![j]! + SKIP_COST,
        cost[i]![j - 1]! + SKIP_COST,
      )
    }
  }
  const pairs: [number, number][] = []
  let i = text.length
  let j = audio.length
  while (i > 0 && j > 0) {
    if (cost[i]![j] === cost[i - 1]![j - 1]! + Math.abs(text[i - 1]! - audio[j - 1]!)) {
      pairs.unshift([i - 1, j - 1])
      i -= 1
      j -= 1
    } else if (cost[i]![j] === cost[i - 1]![j]! + SKIP_COST) {
      i -= 1
    } else {
      j -= 1
    }
  }
  return pairs
}

/**
 * Where a place in the text (a code unit offset) is said, in seconds of its
 * audio: the text starts with the voice and ends with it, and its pauses
 * (punctuation) fall in the audio's pauses, in order; between those anchors
 * by its share of the characters. Null without voicing.
 */
export function textTimeOnAudio(
  text: string,
  voicing: AudioVoicing | null,
): ((textOffset: number) => number) | null {
  if (!voicing || !(voicing.voiceEnd > voicing.voiceStart) || !text) return null
  const pauses: [number, number][] = []
  let offset = 0
  let run: number | null = null
  for (const symbol of text) {
    const pause = visualSpeechPauseSeconds(symbol)
    if (pause !== null && pause >= TEXT_PAUSE_SECONDS) {
      run ??= offset
    } else if (run !== null) {
      // A pause before the first word or after the last is not between words.
      if (run > 0) pauses.push([run, offset])
      run = null
    }
    offset += symbol.length
  }
  // The full stop a text ends on is after the voice, as it is for the mouth.
  const length = run || text.length
  const voiced = voicing.voiceEnd - voicing.voiceStart
  const matched = matchInOrder(
    pauses.map(([start, end]) => (start + end) / 2 / length),
    voicing.pauses.map(([start, end]) => ((start + end) / 2 - voicing.voiceStart) / voiced),
  )
  const anchors: [number, number][] = [[0, voicing.voiceStart]]
  for (const [t, a] of matched) {
    anchors.push([pauses[t]![0], voicing.pauses[a]![0]], [pauses[t]![1], voicing.pauses[a]![1]])
  }
  anchors.push([length, voicing.voiceEnd])
  return (textOffset: number) => {
    const at = Math.max(0, Math.min(length, textOffset))
    for (let i = 1; i < anchors.length; i += 1) {
      const [t0, a0] = anchors[i - 1]!
      const [t1, a1] = anchors[i]!
      if (at <= t1) return t1 > t0 ? a0 + ((at - t0) / (t1 - t0)) * (a1 - a0) : a1
    }
    return voicing.voiceEnd
  }
}
