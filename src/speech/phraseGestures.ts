export const SPEECH_GESTURES = [
  'question',
  'contrast',
  'laugh',
  'hesitate',
  'tease',
  'check-in',
] as const
export type SpeechGesture = (typeof SPEECH_GESTURES)[number]

/** Mask quoted/code content without moving the speech plan's UTF-16 anchors. */
export function unquotedSpeechText(text: string): string {
  return text.replaceAll(
    /```[\s\S]*?(?:```|$)|`[^`]*(?:`|$)|“[^”]*(?:”|$)|‘[^’]*(?:’|$)|「[^」]*(?:」|$)|『[^』]*(?:』|$)|"[^"]*(?:"|$)|https?:\/\/\S+/gu,
    (match) => ' '.repeat(match.length),
  )
}
