import type { PerformanceCue, PerformanceDirective } from '@myriad-you/figure-player/contract'
import type { GoldenScenario } from './goldenRun.fixture'

/**
 * What the golden runs play: each a stretch of what a page does to the figure, and when. Together they give it
 * nothing to do for a while, streamed and spoken replies with their performances and phrases, songs with and
 * without lyrics, touches on every region, moods across every band, typing, thinking, a preview, and all of it at
 * once. They say only what the page does; what the figure makes of it is whatever its direction decides.
 */

function cue(intent: PerformanceCue['intent'], atMs: number, extra: Partial<PerformanceCue> = {}): PerformanceCue {
  return { intent, atMs, intensity: 0.8, tempo: 1, fadeInMs: 220, fadeOutMs: 420, interrupt: 'queue', ...extra }
}

function directive(cues: PerformanceCue[], extra: Partial<PerformanceDirective> = {}): PerformanceDirective {
  return { phase: 'delivery', moodRevision: 999, motionStyle: 'even', plan: { cues }, ...extra }
}

const LYRICS = [
  { time: 1, text: 'la la la, under the moon' },
  { time: 5, text: 'the night is long and so are we' },
  { time: 9.5, text: 'hum along, hum along' },
  { time: 14, text: 'and then the morning comes' },
]

export const GOLDEN_SCENARIOS: readonly GoldenScenario[] = [
  {
    // Nothing is asked of her, except that the pointer comes over the canvas and leaves, and a workbench turns
    // idle motion off and on again.
    name: 'idle',
    durationMs: 24_000,
    start: (stage) => {
      stage.at(9_000, () => stage.pointer(0.4, -0.2, true))
      stage.at(10_500, () => stage.pointer(0, 0, false))
      stage.at(14_000, () => stage.driver({ idleSway: false }))
      stage.at(16_000, () => stage.driver({ idleSway: true }))
    },
  },
  {
    // A reply streamed as text with no audio, in four chunks with questions, a contrast and laughter; then a line
    // spoken with audio, its prosody aligned to it and its mouth from the articulation.
    name: 'speech',
    spoken: ['Actually, this is important: do you want to try again? Haha, maybe not.'],
    durationMs: 16_000,
    start: (stage) => {
      stage.setMood(76, 'talking')
      stage.speakText('reply-1', 'u-1', ['你今天过得怎么样？', '我觉得还不错，但是有点累。', '哈哈哈，其实没关系！', 'But really, what do you think?'], 450)
      stage.at(8_000, () => stage.speakAudio('reply-2', 'u-2', 'Actually, this is important: do you want to try again? Haha, maybe not.', 5_200))
      stage.at(14_000, () => stage.setMood(76, 'idle'))
    },
  },
  {
    // Performances with phrases for a reply, before and while it is spoken; phrases for nine more replies at once;
    // a reply cancelled while it is spoken and spoken again; the same cues sent twice in a short while.
    name: 'phrases',
    spoken: ['Hmm, let me check-in: are you okay? I mean it, really.', 'Do you really think so? Then I will not hold back.', 'Are you sure? Then let us go.'],
    durationMs: 24_000,
    start: (stage) => {
      const text = '你真的这么想吗？那我就不客气了。'
      stage.perform(directive([cue('question', 0), cue('emphasize', 600, { interrupt: 'if-lower' })], {
        plan: { cues: [cue('question', 0), cue('emphasize', 600, { interrupt: 'if-lower' })], baseline: { expression: 'warm', posture: 'open', motionEnergy: 1, attention: 0.7 } },
        phrases: [{ text: '你真的这么想吗', intent: 'tease' }],
      }), 'reply-p')
      stage.at(300, () => stage.speakText('reply-p', 'u-p', [text.slice(0, 8), text.slice(8)], 400))
      stage.at(1_400, () => stage.perform(directive([cue('delight', 0, { interrupt: 'replace' })], {
        phrases: [{ text: '那我就不客气了', intent: 'laugh' }, { text: '你真的', intent: 'ask' }],
      }), 'reply-p'))
      stage.at(6_000, () => stage.perform(directive([cue('think', 0), cue('greet', 200, { interrupt: 'replace' }), cue('respond', 400, { interrupt: 'if-lower' })], { phase: 'reaction' }), 'reply-q'))
      stage.at(7_000, () => stage.speakAudio('reply-q', 'u-q', 'Hmm, let me check-in: are you okay? I mean it, really.', 4_000))
      stage.at(7_100, () => stage.perform(directive([], { phrases: [{ text: 'are you okay', intent: 'check-in' }, { text: 'I mean it', intent: 'explain' }] }), 'reply-q'))
      // The same cue again soon after, in the same reply: she does not repeat herself.
      stage.at(11_200, () => stage.perform(directive([cue('question', 0, { intensity: 0.7 })], { phrases: [{ text: 'Do you really think so', intent: 'ask' }] }), 'reply-r'))
      stage.at(11_300, () => stage.speakAudio('reply-r', 'u-r', 'Do you really think so? Then I will not hold back.', 2_600))
      stage.at(11_700, () => stage.perform(directive([cue('question', 0, { intensity: 0.75 })]), 'reply-r'))
      // Phrases for nine replies arrive; the first is spoken last, after the others pushed its phrases out.
      for (let reply = 0; reply < 9; reply += 1) {
        stage.at(15_000 + reply * 20, () => stage.perform(directive([], { phrases: [{ text: 'Are you sure', intent: 'tease' }] }), `evict-${reply}`))
      }
      stage.at(15_400, () => stage.speakAudio('evict-0', 'u-e', 'Are you sure? Then let us go.', 2_200))
      // A reply with a phrase is dropped while it is spoken and then spoken again from the start.
      stage.at(18_000, () => stage.perform(directive([], { phrases: [{ text: '真的吗', intent: 'tease' }] }), 'reply-c'))
      stage.at(18_100, () => stage.speakText('reply-c', 'u-c1', ['真的吗？', '那好吧。'], 300))
      stage.at(18_500, () => stage.cancelSpeech('reply-c'))
      stage.at(18_900, () => stage.speakText('reply-c', 'u-c2', ['真的吗？', '那好吧。'], 300))
      // The same body cue again a little later, in the same reply: she does not repeat herself.
      stage.at(21_000, () => stage.perform(directive([cue('respond', 0, { tempo: 1.4, fadeInMs: 80, fadeOutMs: 120, holdMs: 0 })]), 'reply-g'))
      stage.at(22_200, () => stage.perform(directive([cue('respond', 0, { intensity: 0.81, tempo: 1.4, fadeInMs: 80, fadeOutMs: 120, holdMs: 0 })]), 'reply-g'))
    },
  },
  {
    // Typing for five and a half seconds, a pause, and typing again; between the two the page lets go of the
    // runtime and takes it again.
    name: 'listening',
    durationMs: 12_000,
    start: (stage) => {
      stage.at(500, () => stage.typing(5_500, 180))
      stage.at(6_200, () => stage.release())
      stage.at(7_000, () => stage.retain())
      stage.at(8_000, () => stage.typing(1_500, 220))
    },
  },
  {
    // A song with lyrics on a steady beat, and the seconds after it stops.
    name: 'singing',
    durationMs: 22_000,
    // A stretch in the middle at almost no loudness.
    music: { track: { trackId: 'golden-song', duration: 20, lines: LYRICS }, startMs: 500, stopMs: 18_500, bpm: 112, soft: [{ from: 11.5, to: 13, energy: 0.01 }] },
    start: () => {},
  },
  {
    // An instrumental at a faster beat with no lyrics, a soft passage early on, then another track.
    name: 'instrumental',
    durationMs: 20_000,
    music: { track: { trackId: 'golden-instrumental', duration: 30 }, startMs: 200, stopMs: 19_000, bpm: 128, soft: [{ from: 2, to: 3.5, energy: 0.08 }] },
    start: (stage) => {
      stage.at(14_000, () => stage.setTrack({ trackId: 'golden-instrumental-2', duration: 30 }))
    },
  },
  {
    // A hair stroke the server appraises as accepted, and right after it a proactive line with a performance;
    // another stroke; four face taps; a hold on an accessory the server appraises as hesitant; a hold on her body.
    name: 'touch',
    spoken: ['Hey, that tickles.'],
    durationMs: 20_000,
    start: (stage) => {
      stage.touch({ region: 'hair', gesture: 'stroke', durationMs: 2_200, move: { x: 0.004, y: 0.001 }, refine: 'accept' })
      stage.at(3_000, () => stage.touchSpeech('touch-line', 'Hey, that tickles.', directive([cue('silly', 0)], { phase: 'proactive', phrases: [{ text: 'tickles', intent: 'tease' }] })))
      stage.at(5_900, () => stage.touch({ region: 'hair', gesture: 'stroke', durationMs: 1_500, move: { x: -0.003, y: 0.001 } }))
      stage.at(9_000, () => stage.touch({ region: 'face', gesture: 'tap', durationMs: 120 }))
      stage.at(9_500, () => stage.touch({ region: 'face', gesture: 'tap', durationMs: 120 }))
      stage.at(10_000, () => stage.touch({ region: 'face', gesture: 'tap', durationMs: 120 }))
      stage.at(10_500, () => stage.touch({ region: 'face', gesture: 'tap', durationMs: 120 }))
      stage.at(12_500, () => stage.touch({ region: 'accessory', gesture: 'hold', durationMs: 1_600, refine: 'hesitate' }))
      stage.at(15_500, () => stage.touch({ region: 'body', gesture: 'hold', durationMs: 900 }))
    },
  },
  {
    // At the lowest mood, a hair stroke, then a proactive line whose performance asks for a playful cue; then a
    // hold on her face.
    name: 'touch-floor',
    spoken: ['Please, not now.'],
    durationMs: 14_000,
    start: (stage) => {
      stage.setMood(5, 'idle', 30)
      stage.at(500, () => stage.touch({ region: 'hair', gesture: 'stroke', durationMs: 2_200, move: { x: 0.003, y: 0.002 } }))
      stage.at(3_500, () => stage.touchSpeech('floor-line', 'Please, not now.', directive([cue('silly', 0)], { phase: 'proactive', phrases: [{ text: 'not now', intent: 'hesitate' }] })))
      stage.at(8_000, () => stage.touch({ region: 'face', gesture: 'hold', durationMs: 1_200 }))
    },
  },
  {
    // Her mood set through every band, by the page and by state events, a reply with a baseline over it, a touch,
    // a stretch of thinking, and the lowest mood.
    name: 'mood',
    durationMs: 22_000,
    start: (stage) => {
      stage.at(1_000, () => stage.setMood(20, 'idle', 30))
      stage.at(3_500, () => stage.setMood(45, 'idle', 80))
      stage.at(4_200, () => stage.touch({ region: 'hair', gesture: 'hold', durationMs: 1_000 }))
      stage.at(6_000, () => stage.stateEvent(90, 85, 3))
      stage.at(6_100, () => stage.setMood(90, 'idle', 85))
      stage.at(8_000, () => stage.perform(directive([cue('delight', 0)], {
        moodRevision: 4,
        plan: { cues: [cue('delight', 0)], baseline: { expression: 'warm', posture: 'open', motionEnergy: 1.2, attention: 0.9, face: 'smile' } },
      }), 'reply-m'))
      stage.at(11_000, () => stage.stateEvent(35, 40, 5))
      stage.at(11_100, () => stage.setMood(35, 'idle', 40))
      stage.at(13_000, () => stage.setMood(60, 'thinking', 50))
      stage.at(16_000, () => stage.setMood(60, 'idle', 50))
      stage.at(17_000, () => stage.setMood(5, 'idle', 20))
    },
  },
  {
    // Eighteen and a half seconds of thinking, a short streamed line, then thinking again.
    name: 'thinking',
    durationMs: 30_000,
    start: (stage) => {
      stage.at(500, () => stage.setMood(60, 'thinking', 50))
      stage.at(19_000, () => stage.setMood(60, 'idle', 50))
      stage.at(19_500, () => stage.speakText('reply-t', 'u-t', ['嗯，我想好了。', '就这样吧。'], 400))
      stage.at(24_000, () => stage.setMood(60, 'thinking', 50))
    },
  },
  {
    // Everything at once: a song, replies streamed and spoken over it with cues, a touch, thinking, typing and the
    // pointer.
    name: 'arbitration',
    spoken: ['Ha, okay! But listen: this part is the best.'],
    durationMs: 18_000,
    music: { track: { trackId: 'golden-busy', duration: 30, lines: LYRICS }, startMs: 0, stopMs: 16_000, bpm: 100 },
    start: (stage) => {
      stage.at(1_500, () => stage.pointer(-0.5, 0.1, true))
      stage.at(2_000, () => stage.speakText('reply-a', 'u-a', ['你听，这首歌怎么样？', '但是我更喜欢上一首。'], 350))
      stage.at(2_200, () => stage.perform(directive([cue('emphasize', 0), cue('lovestruck', 900, { interrupt: 'if-lower' })]), 'reply-a'))
      stage.at(3_000, () => stage.touch({ region: 'hair', gesture: 'stroke', durationMs: 1_800, move: { x: -0.003, y: 0.002 } }))
      stage.at(5_500, () => stage.setMood(55, 'thinking', 60))
      stage.at(6_500, () => stage.typing(1_200, 200))
      stage.at(8_500, () => stage.setMood(80, 'idle', 70))
      stage.at(9_000, () => stage.speakAudio('reply-b', 'u-b', 'Ha, okay! But listen: this part is the best.', 3_000))
      stage.at(9_100, () => stage.perform(directive([cue('angry', 0, { interrupt: 'replace' }), cue('dizzy', 1_200)]), 'reply-b'))
      stage.at(11_000, () => stage.touch({ region: 'face', gesture: 'tap', durationMs: 100 }))
      stage.at(13_000, () => stage.pointer(0, 0, false))
    },
  },
  {
    // A preview: its own coordinator on its own clock, with no music and no crypto.randomUUID for its leases.
    name: 'preview',
    preview: true,
    withoutRandomUuid: true,
    durationMs: 10_000,
    start: (stage) => {
      stage.at(500, () => stage.perform(directive([cue('greet', 0), cue('think', 1_500)], {
        plan: { cues: [cue('greet', 0), cue('think', 1_500)], baseline: { expression: 'steady', posture: 'neutral', motionEnergy: 1, attention: 0.6 } },
      }), 'preview-1'))
      stage.at(1_000, () => stage.speakText('preview-1', 'u-pv', ['你好呀，', '今天想聊点什么？'], 300))
      stage.at(6_000, () => stage.setMood(30, 'idle', 70))
    },
  },
]
