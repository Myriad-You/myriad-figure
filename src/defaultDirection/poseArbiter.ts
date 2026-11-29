import type { PoseOccupancy } from '../anime25drig/poseGate'
import type { PoseArbiter, PoseSituation } from '../figureDirection'

/** Every source that is running has its full room; who owns a channel alone decides what reaches it. */
export const OWNERSHIP_ONLY_POSE_ARBITER: PoseArbiter = {
  occupancy: (_deltaSeconds: number, situation: Readonly<PoseSituation>): PoseOccupancy => {
    const looking = situation.automation ? 1 : 0
    return {
      glance: looking,
      random: situation.pointerDriven ? 0 : looking,
      coSpeech: situation.speaking ? 1 : 0,
      groove: situation.singing ? 1 : 0,
      thinking: situation.thinking ? 1 : 0,
      speechMouth: situation.speaking ? 1 : 0,
      grooveMouth: situation.singing && !situation.speaking ? 1 : 0,
    }
  },
}
