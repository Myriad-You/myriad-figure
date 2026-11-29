import type { MusicMode } from '../singing/musicSignal'
import type { BehaviorQuality } from './behavior'

export const MUSIC_QUALITY: Readonly<Record<MusicMode, BehaviorQuality>> = {
  listen: {
    extent: 1.08,
    tempo: 0.82,
    power: 0.78,
    fluidity: 0.92,
    directness: 0.58,
    rebound: 0.3,
    asymmetry: 0.36,
    density: 0.65,
  },
  hum: {
    extent: 1.12,
    tempo: 0.84,
    power: 0.85,
    fluidity: 0.94,
    directness: 0.6,
    rebound: 0.35,
    asymmetry: 0.4,
    density: 0.72,
  },
  sing: {
    extent: 1.2,
    tempo: 0.85,
    power: 0.92,
    fluidity: 0.94,
    directness: 0.7,
    rebound: 0.3,
    asymmetry: 0.44,
    density: 0.76,
  },
  settle: {
    extent: 1,
    tempo: 0.7,
    power: 0.65,
    fluidity: 1.1,
    directness: 0.45,
    rebound: 0.1,
    asymmetry: 0.3,
    density: 0.3,
  },
}
