import type { SpeechViseme } from './articulation'
import {
  MAX_VISUAL_SPEECH_TEXT_UNITS,
  VISUAL_SPEECH_ARTICULATION_SCALE,
  visualSpeechPauseSeconds,
} from './textTiming'

export interface TextVisemeCue {
  viseme: SpeechViseme
  duration: number
  emphasis: boolean
  /**
   * How far this vowel opens against its shape's usual opening: a u is a
   * smaller round than an o, an i a flatter spread than an e. Default 1.
   */
  openness?: number
  /** A consonant beside a vowel, or a っ: however long a note is held, this is not what holds it. */
  consonant?: true
  /** A っ: a silence in the voice, unlike the lips of a p. */
  stop?: true
}

/** A u against an o, an i against an e. */
const CLOSE_ROUND = 0.65
const CLOSE_SPREAD = 0.72

const HAN_RUN = /\p{Script=Han}+/gu
const HAN_CHAR = /\p{Script=Han}/u
const JAPANESE_CHAR = /[\p{Script=Hiragana}\p{Script=Katakana}ー]/u
const LATIN_RUN = /[a-z]+(?:['’][a-z]+)*/gi

interface Mouth {
  viseme: SpeechViseme
  openness: number
}

const NARROW: Mouth = { viseme: 'narrow', openness: 1 }
const KANA_I: Mouth = { viseme: 'wide', openness: CLOSE_SPREAD }
const KANA_U: Mouth = { viseme: 'round', openness: CLOSE_ROUND }
/** The kana of each vowel, small ones included. A katakana reads as its hiragana. */
const KANA_ROWS: ReadonlyArray<readonly [Mouth, string]> = [
  [{ viseme: 'open', openness: 1 }, 'あかがさざただなはばぱまやらわぁゃゎゕゖ'],
  [KANA_I, 'いきぎしじちぢにひびぴみりゐぃ'],
  [KANA_U, 'うくぐすずつづぬふぶぷむゆるゔぅゅ'],
  [{ viseme: 'wide', openness: 1 }, 'えけげせぜてでねへべぺめれゑぇ'],
  [{ viseme: 'round', openness: 1 }, 'おこごそぞとどのほぼぽもよろをぉょ'],
]
const KANA_VOWELS = new Map(KANA_ROWS.flatMap(([mouth, row]) => Array.from(row, (kana) => [kana, mouth] as const)))
const KANA_LABIAL = /[ばびぶべぼぱぴぷぺぽまみむめもゔ]/u
const KANA_SMALL = /[ぁぃぅぇぉゃゅょゎ]/u

/** Converts streamed display text to a compact visual-only speech timeline. */
export async function compileTextVisemes(
  text: string,
  locale?: string,
): Promise<TextVisemeCue[]> {
  const normalized = text
    .normalize('NFKC')
    .slice(0, MAX_VISUAL_SPEECH_TEXT_UNITS)
  const output: TextVisemeCue[] = []
  const language = locale?.toLowerCase() || ''
  if (language.startsWith('ja')) {
    compileNonHan(normalized, language, output)
    return coalesce(output)
  }
  let pinyin: (typeof import('pinyin-pro'))['pinyin'] | null = null
  if (HAN_CHAR.test(normalized)) {
    try {
      pinyin = (await import('pinyin-pro')).pinyin
    } catch {
      pinyin = null
    }
  }
  let cursor = 0
  for (const match of normalized.matchAll(HAN_RUN)) {
    const index = match.index ?? 0
    compileNonHan(normalized.slice(cursor, index), language, output)
    if (pinyin) {
      try {
        compileHan(match[0], output, pinyin)
      } catch {
        compileUnknownHan(match[0], output)
      }
    } else {
      compileUnknownHan(match[0], output)
    }
    cursor = index + match[0].length
  }
  compileNonHan(normalized.slice(cursor), language, output)
  return coalesce(output)
}

function compileUnknownHan(text: string, output: TextVisemeCue[]): void {
  const options: SpeechViseme[] = ['narrow', 'open', 'wide', 'round']
  for (const symbol of text) {
    const viseme = options[symbol.codePointAt(0)! % options.length]
    push(output, viseme, 0.195, viseme === 'open')
  }
}

function compileHan(
  text: string,
  output: TextVisemeCue[],
  pinyin: (typeof import('pinyin-pro'))['pinyin'],
): void {
  const syllables = pinyin(text, {
    toneType: 'none',
    type: 'array',
  }) as string[]
  for (const raw of syllables) {
    const syllable = raw.toLowerCase().replaceAll(/[^a-zü]/g, '')
    if (!syllable) continue
    const initial = syllable.match(/^(?:[csz]h|[b-df-hj-np-tw-z])/)?.[0]
    if (initial && /^[bpm]$/.test(initial)) {
      pushConsonant(output, 'closed', 0.05)
    } else if (initial === 'w') {
      // A w glides in from a u.
      pushConsonant(output, 'round', 0.06, CLOSE_ROUND)
    } else if (initial) {
      pushConsonant(output, 'narrow', 0.05)
    }
    const final = syllable.slice(initial?.length || 0) || syllable
    const apical = final === 'i' && /^(?:[csz]h|[crsz])$/.test(initial || '')
    const vowel = apical ? { viseme: 'narrow' as const, openness: 1 } : chineseFinalVowel(final)
    push(output, vowel.viseme, initial ? 0.145 : 0.195, isOpenFinal(final), vowel.openness)
  }
}

/** The mouth a final is held in: its main vowel, not whichever letter comes first. */
function chineseFinalVowel(final: string): { viseme: SpeechViseme, openness: number } {
  // a leads wherever it is (ai, ao, ian, uang): hao is open, not round.
  if (final.includes('a')) return { viseme: 'open', openness: 1 }
  if (/o/.test(final)) return { viseme: 'round', openness: 1 }
  if (/[uüv]/.test(final) && !/e/.test(final)) return { viseme: 'round', openness: CLOSE_ROUND }
  if (/e/.test(final)) return { viseme: 'wide', openness: 1 }
  if (/i/.test(final)) return { viseme: 'wide', openness: CLOSE_SPREAD }
  return { viseme: 'narrow', openness: 1 }
}

function isOpenFinal(final: string): boolean {
  return final.includes('a')
}

function compileNonHan(
  text: string,
  language: string,
  output: TextVisemeCue[],
): void {
  let latinStart = 0
  for (const match of text.matchAll(LATIN_RUN)) {
    const index = match.index ?? 0
    compileSymbols(text.slice(latinStart, index), language, output)
    compileLatinWord(match[0], output)
    latinStart = index + match[0].length
  }
  compileSymbols(text.slice(latinStart), language, output)
}

function compileSymbols(
  text: string,
  language: string,
  output: TextVisemeCue[],
): void {
  const symbols = Iterator.from(text).toArray()
  for (let index = 0; index < symbols.length; index += 1) {
    const symbol = symbols[index]
    if (
      JAPANESE_CHAR.test(symbol) ||
      (language.startsWith('ja') && /[\p{Script=Han}ヶヵ]/u.test(symbol))
    ) {
      compileJapanese(symbols, index, output)
      continue
    }
    const pause = visualSpeechPauseSeconds(symbol)
    if (pause !== null) {
      push(output, 'rest', pause, false)
    } else if (/\p{Number}/u.test(symbol)) {
      const options: SpeechViseme[] = ['narrow', 'wide', 'open', 'round']
      const viseme = options[symbol.codePointAt(0)! % options.length]
      push(output, viseme, 0.15, viseme === 'open')
    }
  }
}

/** One kana, or a kanji said in Japanese. */
function compileJapanese(symbols: readonly string[], index: number, output: TextVisemeCue[]): void {
  const kana = hiragana(symbols[index])
  const next = hiragana(symbols[index + 1] ?? '')
  if (kana === 'っ') {
    pushConsonant(output, 'closed', 0.135)
    output.at(-1)!.stop = true
    return
  }
  if (kana === 'ん') {
    // An n takes the place of what follows it: the lips meet before a b, p or m.
    if (KANA_LABIAL.test(next)) push(output, 'closed', 0.135, false)
    else push(output, 'narrow', 0.135, false)
    return
  }
  if (KANA_LABIAL.test(kana)) pushConsonant(output, 'closed', 0.04)
  if (givesWay(symbols[index], next)) {
    // きょ is one beat, held in its o; ふぁ comes in from the rounding of its ふ.
    if (/[うくぐふ]/u.test(kana)) pushConsonant(output, 'round', 0.04, CLOSE_ROUND)
    else if (kana !== 'ゔ') pushConsonant(output, 'narrow', 0.04)
    return
  }
  const mouth = japaneseMouth(symbols, index)
  if (mouth) push(output, mouth.viseme, 0.135, mouth.viseme === 'open', mouth.openness)
}

/** Whether a small kana after this one takes its vowel (きょ, ティ, トゥ) and does not just draw it out (ねぇ, ありがとぅ). */
function givesWay(symbol: string, next: string): boolean {
  const kana = hiragana(symbol)
  if (!KANA_SMALL.test(next) || KANA_SMALL.test(kana)) return false
  const vowel = KANA_VOWELS.get(kana)
  if (vowel === KANA_VOWELS.get(next) && !/[ゃゅょゎ]/u.test(next)) return false
  return vowel === KANA_I || vowel === KANA_U || /[てでテデトド]/u.test(symbol)
}

/** The mouth a Japanese symbol is held in, or null when it has none of its own. */
function japaneseMouth(symbols: readonly string[], index: number): Mouth | null {
  let at = index
  while (at >= 0 && symbols[at] === 'ー') at -= 1
  if (at < 0) return NARROW
  const kana = hiragana(symbols[at])
  if (kana === 'ん') return NARROW
  if (kana === 'っ') return { viseme: 'closed', openness: 1 }
  const vowel = KANA_VOWELS.get(kana)
  if (vowel) return vowel
  if (HAN_CHAR.test(kana)) {
    const options: SpeechViseme[] = ['narrow', 'open', 'wide', 'round']
    return { viseme: options[kana.codePointAt(0)! % options.length], openness: 1 }
  }
  return null
}

function hiragana(symbol: string): string {
  return symbol >= 'ァ' && symbol <= 'ヶ' ? String.fromCodePoint(symbol.codePointAt(0)! - 0x60) : symbol
}

function compileLatinWord(word: string, output: TextVisemeCue[]): void {
  const lower = word.toLowerCase()
  let index = 0
  let firstVowel = true
  while (index < lower.length) {
    const rest = lower.slice(index)
    const pair = rest.slice(0, 2)
    if (/^(?:th|sh|ch|zh)/.test(rest)) {
      pushConsonant(output, 'narrow', 0.055)
      index += 2
    } else if (rest.startsWith('j')) {
      pushConsonant(output, 'narrow', 0.055)
      index += 1
    } else if (/^[bmp]/.test(rest)) {
      pushConsonant(output, 'closed', 0.05)
      index += 1
    } else if (rest.startsWith('oo')) {
      push(output, 'round', 0.13, firstVowel, CLOSE_ROUND)
      firstVowel = false
      index += 2
    } else if (/^(?:ou|ow|oa|or)/.test(rest)) {
      push(output, 'round', 0.13, firstVowel)
      firstVowel = false
      index += 2
    } else if (/^(?:ee|ie)/.test(rest)) {
      push(output, 'wide', 0.12, firstVowel, CLOSE_SPREAD)
      firstVowel = false
      index += 2
    } else if (/^(?:ea|ei|ey)/.test(rest)) {
      push(output, 'wide', 0.12, firstVowel)
      firstVowel = false
      index += 2
    } else if (/^(?:ai|ay|au|aw)/.test(rest)) {
      push(output, 'open', 0.13, firstVowel)
      firstVowel = false
      index += 2
    } else if (/^[ou]/.test(rest)) {
      push(output, 'round', 0.11, firstVowel, rest.startsWith('u') ? CLOSE_ROUND : 1)
      firstVowel = false
      index += 1
    } else if (/^[eiy]/.test(rest)) {
      push(output, 'wide', 0.105, firstVowel, rest.startsWith('e') ? 1 : CLOSE_SPREAD)
      firstVowel = false
      index += 1
    } else if (rest.startsWith('a')) {
      push(output, 'open', 0.12, firstVowel)
      firstVowel = false
      index += 1
    } else if (/^[fv]/.test(rest)) {
      pushConsonant(output, 'narrow', 0.06)
      index += 1
    } else if (/^[wq]/.test(rest)) {
      pushConsonant(output, 'round', 0.06, CLOSE_ROUND)
      index += 1
    } else {
      pushConsonant(output, 'narrow', 0.05)
      index += pair.length > 0 ? 1 : lower.length
    }
  }
  push(output, 'rest', 0.035, false)
}

function push(
  output: TextVisemeCue[],
  viseme: SpeechViseme,
  duration: number,
  emphasis: boolean,
  openness = 1,
): void {
  output.push({
    viseme,
    duration:
      viseme === 'rest'
        ? duration
        : duration * VISUAL_SPEECH_ARTICULATION_SCALE,
    emphasis,
    ...(openness !== 1 ? { openness } : {}),
  })
}

function pushConsonant(output: TextVisemeCue[], viseme: SpeechViseme, duration: number, openness = 1): void {
  push(output, viseme, duration, false, openness)
  output.at(-1)!.consonant = true
}

function coalesce(input: TextVisemeCue[]): TextVisemeCue[] {
  const output: TextVisemeCue[] = []
  for (const cue of input) {
    const previous = output.at(-1)
    const limit = cue.viseme === 'rest' ? 0.64 : 0.28
    if (
      previous?.viseme === cue.viseme &&
      (previous.openness ?? 1) === (cue.openness ?? 1) &&
      // Lips held shut through an ん are held apart from those of the p after it.
      (cue.viseme !== 'closed' || previous.consonant === cue.consonant) &&
      previous.duration + cue.duration <= limit
    ) {
      previous.duration += cue.duration
      previous.emphasis ||= cue.emphasis
      if (cue.stop) previous.stop = true
      // Run into a vowel of its own shape, a consonant is part of it.
      if (!cue.consonant) delete previous.consonant
    } else {
      output.push({ ...cue })
    }
  }
  return output
}
