import { PitchDetector } from 'pitchy';

import {
  MAX_PITCH_HZ,
  MIN_PITCH_HZ,
  PITCH_CLARITY_THRESHOLD,
  PITCH_RMS_GATE,
  PITCH_WINDOW_SAMPLES,
} from './constants';
import type { PitchMeasurement } from './types';

type Detection = Omit<PitchMeasurement, 'observedAtSec'>;

function sampleRms(samples: Float32Array): number {
  let sum = 0;
  for (const sample of samples) {
    sum += sample * sample;
  }
  return Math.sqrt(sum / samples.length);
}

export function createPitchDetector(): PitchDetector<Float32Array> {
  return PitchDetector.forFloat32Array(PITCH_WINDOW_SAMPLES);
}

export function detectPitch(
  detector: PitchDetector<Float32Array>,
  samples: Float32Array,
  sampleRate: number,
): Detection {
  const rms = sampleRms(samples);
  if (!Number.isFinite(rms) || rms < PITCH_RMS_GATE || sampleRate <= 0) {
    return { hz: null, clarity: 0, rms: Number.isFinite(rms) ? rms : 0 };
  }
  const [hz, clarity] = detector.findPitch(samples, sampleRate);
  const voiced =
    Number.isFinite(hz) &&
    clarity >= PITCH_CLARITY_THRESHOLD &&
    hz >= MIN_PITCH_HZ &&
    hz <= MAX_PITCH_HZ;
  return { hz: voiced ? hz : null, clarity, rms };
}

export function detectPitchFromSamples(
  detector: PitchDetector<Float32Array>,
  samples: Float32Array,
  sampleRate: number,
): number | null {
  return detectPitch(detector, samples, sampleRate).hz;
}
