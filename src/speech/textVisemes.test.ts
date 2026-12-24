import assert from 'node:assert/strict'
import test from 'node:test'
import { compileTextVisemes } from './textVisemes'

async function vowels(text: string, locale: string) {
  const cues = await compileTextVisemes(text, locale)
  return cues
    .filter((cue) => cue.viseme !== 'rest' && cue.viseme !== 'closed' && cue.viseme !== 'narrow')
    .map((cue) => `${cue.viseme}:${cue.openness ?? 1}`)
}

test('a u is a smaller round than an o, an i a flatter spread than an e', async () => {
  const [u, o] = await vowels('うお', 'ja')
  assert.ok(u.startsWith('round:') && o === 'round:1', `${u} ${o}`)
  assert.ok(Number(u.split(':')[1]) < 1)
  const [i, e] = await vowels('いえ', 'ja')
  assert.ok(i.startsWith('wide:') && e === 'wide:1', `${i} ${e}`)
  assert.ok(Number(i.split(':')[1]) < 1)
  const english = await vowels('moon more meet met', 'en')
  assert.deepEqual(english.map((cue) => Number(cue.split(':')[1]) < 1), [true, false, false, true, false])
})

test('a Chinese final is held in its main vowel: 好 opens, 我 rounds, 五 rounds small, 你 spreads', async () => {
  // The final, after any glide into it.
  const final = async (text: string) => (await vowels(text, 'zh')).at(-1)!
  const hao = await final('好')
  const wo = await final('我')
  const wu = await final('五')
  const ni = await final('你')
  assert.equal(hao, 'open:1')
  assert.equal(wo, 'round:1')
  assert.ok(wu.startsWith('round:') && Number(wu.split(':')[1]) < 1, wu)
  assert.ok(ni.startsWith('wide:') && Number(ni.split(':')[1]) < 1, ni)
})

async function mouths(text: string) {
  return (await compileTextVisemes(text, 'ja')).map((cue) => cue.viseme)
}

test('every kana has a mouth, small ones, ん and ヴ too', async () => {
  for (const [from, to] of ['ぁゖ', 'ァヶ']) {
    for (let code = from.codePointAt(0)!; code <= to.codePointAt(0)!; code++) {
      const kana = String.fromCodePoint(code)
      assert.ok((await mouths(kana)).length > 0, kana)
    }
  }
  assert.deepEqual(await mouths('ァヴヶ'), await mouths('ぁゔゖ'))
})

test('a small kana takes the beat of the one before it: きょ is held in its o, ティ in its i', async () => {
  assert.deepEqual(await vowels('きょ', 'ja'), ['round:1'])
  assert.deepEqual(await vowels('ティ', 'ja'), await vowels('い', 'ja'))
  assert.deepEqual(await mouths('ファ'), ['round', 'open'])
  assert.deepEqual(await mouths('ヴァ'), ['closed', 'open'])
  assert.equal((await compileTextVisemes('ふゅ', 'ja')).length, 1)
  assert.deepEqual(await vowels('トゥ', 'ja'), await vowels('う', 'ja'))
  const [glide, vowel] = await compileTextVisemes('きょ', 'ja')
  assert.ok(glide.consonant && glide.duration < vowel.duration / 2)
})

test('a small kana that only draws the vowel out leaves it its beat', async () => {
  assert.deepEqual(await vowels('ねぇ', 'ja'), await vowels('ねえ', 'ja'))
  assert.deepEqual(await vowels('だよぅ', 'ja'), await vowels('だよう', 'ja'))
  assert.deepEqual(await vowels('とぅ', 'ja'), await vowels('とう', 'ja'))
})

test('the lips meet in an ん before a b, p or m, and not elsewhere', async () => {
  assert.deepEqual(await mouths('ほん'), ['round', 'narrow'])
  assert.deepEqual(await mouths('さんぽ'), ['open', 'closed', 'closed', 'round'])
  assert.deepEqual(await mouths('サンバ'), ['open', 'closed', 'closed', 'open'])
})

test('a ー holds the vowel before it however long it runs', async () => {
  assert.deepEqual(await vowels('ティーー', 'ja'), await vowels('いいい', 'ja'))
})
