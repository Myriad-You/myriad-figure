import type { TouchSource } from '../figureDirection'
import type { TouchObservation, TouchRegion } from '../interaction/touchGesture'
import type { PresentedTouchReaction, TouchReaction } from '../interaction/touchReaction'
import type { BehaviorPlan } from '../motion/behavior'
import type { MotionChannel } from '../motion/channels'
import type { MotionLeaseHandle, RigMotionCoordinator } from '../motion/coordinator'

/** What she does when touched there, whoever touches her and however she feels. */
export const REGION_REACTION: Readonly<Record<TouchRegion, TouchReaction>> = {
  hair: 'accept',
  face: 'notice',
  accessory: 'notice',
  body: 'hesitate',
}
/** How long a reaction takes to come in, and to go once the finger has left. */
export const TOUCH_ONSET_MS = 180
export const TOUCH_RELEASE_MS = 600

const CHANNELS: readonly MotionChannel[] = ['expression', 'gaze', 'headBody']

interface Contact {
  owner: string
  id: number
  region: TouchRegion
  gesture: TouchObservation['gesture']
  reaction: TouchReaction
  x: number
  y: number
  startedAtMs: number
  endedAtMs: number | null
}

/**
 * A finger on her: one fixed reaction per region (REGION_REACTION), held while the
 * finger stays and let go after it leaves. The server's appraisal of the contact
 * replaces that reaction as it comes; nothing of it is carried into what she says
 * next, and her mood does not change it.
 */
export class RegionTouchSource implements TouchSource {
  private contact: Contact | null = null
  private plan: BehaviorPlan | null = null
  private lease: MotionLeaseHandle | null = null
  private meaning = 0
  private releaseTimer: ReturnType<typeof setTimeout> | null = null
  private readonly presented = new Map<string, { contactId: number, reaction: TouchReaction }>()

  constructor(private readonly coordinator: RigMotionCoordinator, private readonly changed: () => void) {}

  current(): BehaviorPlan | null {
    return this.plan
  }

  update(owner: string, touch: TouchObservation, nowMs: number): void {
    if (touch.phase === 'cancel') {
      if (this.contact?.owner === owner && this.contact.id === touch.id) this.release(owner)
      return
    }
    const known = this.contact
    const same = known?.owner === owner && known.id === touch.id
    if (!same || known.region !== touch.region || known.gesture !== touch.gesture) {
      if (!same) this.cancelTimer()
      this.meaning += 1
      this.contact = {
        owner,
        id: touch.id,
        region: touch.region,
        gesture: touch.gesture,
        reaction: same && known.region === touch.region ? known.reaction : REGION_REACTION[touch.region],
        x: touch.position?.x ?? 0,
        y: touch.position?.y ?? 0,
        startedAtMs: same ? known.startedAtMs : nowMs,
        endedAtMs: null,
      }
    }
    const contact = this.contact!
    if (touch.position) {
      contact.x = touch.position.x
      contact.y = touch.position.y
    }
    if (touch.phase === 'end' && contact.endedAtMs === null) {
      contact.endedAtMs = nowMs
      this.cancelTimer()
      this.releaseTimer = setTimeout(() => this.release(owner), TOUCH_RELEASE_MS)
    }
    this.publish(nowMs)
  }

  notePresented(owner: string, receipt: PresentedTouchReaction | null): void {
    const contact = this.contact
    if (!receipt || contact?.owner !== owner) return
    if (receipt.behaviorId !== behaviorId(contact)) return
    this.presented.set(owner, { contactId: contact.id, reaction: receipt.reaction })
  }

  refine(owner: string, revision: number, reaction: TouchReaction, nowMs: number): void {
    const contact = this.contact
    if (contact?.owner !== owner || revision !== this.meaning || contact.reaction === reaction) return
    contact.reaction = reaction
    this.publish(nowMs)
  }

  version(): number {
    return this.meaning
  }

  displayedReaction(owner: string, contactId: number): TouchReaction | null {
    const shown = this.presented.get(owner)
    return shown?.contactId === contactId ? shown.reaction : null
  }

  expectSpeech(): void {}

  cancelExpectedSpeech(): void {}

  accompanySpeech(): void {}

  acceptsSpeechRefinement(): boolean {
    return true
  }

  speechContinuation(): BehaviorPlan | null {
    return null
  }

  setAffect(): void {}

  release(owner?: string): void {
    if (owner !== undefined && this.contact && this.contact.owner !== owner) return
    this.cancelTimer()
    if (owner === undefined) this.presented.clear()
    this.coordinator.release(this.lease)
    this.lease = null
    const had = this.plan !== null
    this.contact = null
    this.plan = null
    if (had) this.changed()
  }

  private publish(nowMs: number): void {
    const contact = this.contact!
    this.lease = this.coordinator.renew(this.lease, CHANNELS, { nowMs }) ?? this.coordinator.claim('performance', CHANNELS, { nowMs })
    this.plan = touchPlan(contact)
    this.changed()
  }

  private cancelTimer(): void {
    if (this.releaseTimer) clearTimeout(this.releaseTimer)
    this.releaseTimer = null
  }
}

function behaviorId(contact: Readonly<Contact>): string {
  return `touch:${contact.owner}:${contact.id}:${contact.reaction}`
}

function touchPlan(contact: Readonly<Contact>): BehaviorPlan {
  const id = behaviorId(contact)
  const at = contact.startedAtMs
  const peg = (name: string, atMs: number) => ({ id: `${id}:${name}`, atMs, revision: 0 })
  const ended = contact.endedAtMs
  const pegs = [
    peg('start', at),
    peg('ready', at + TOUCH_ONSET_MS * 0.6),
    peg('stroke-start', at + TOUCH_ONSET_MS * 0.8),
    peg('stroke-peak', at + TOUCH_ONSET_MS),
    peg('stroke-end', at + TOUCH_ONSET_MS * 2),
    ...(ended === null ? [] : [peg('relax', Math.max(ended, at + TOUCH_ONSET_MS * 2)), peg('end', Math.max(ended, at + TOUCH_ONSET_MS * 2) + TOUCH_RELEASE_MS)]),
  ]
  return {
    id,
    originMs: at,
    pegs,
    behaviors: [{
      id,
      function: 'attend',
      kind: 'state',
      source: 'performance',
      resources: ['face.expression', 'face.gaze', 'body.head', 'body.torso'],
      channels: CHANNELS,
      timing: {
        start: `${id}:start`,
        ready: `${id}:ready`,
        strokeStart: `${id}:stroke-start`,
        strokePeak: `${id}:stroke-peak`,
        strokeEnd: `${id}:stroke-end`,
        relax: ended === null ? null : `${id}:relax`,
        end: ended === null ? null : `${id}:end`,
      },
      form: { family: 'touch', id: contact.reaction, parameters: { x: contact.x, y: contact.y, caress: contact.gesture === 'stroke' ? 1 : 0 } },
      intensity: 0.8,
    }],
  }
}
