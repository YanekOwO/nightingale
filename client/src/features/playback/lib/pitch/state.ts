import { freqToSemitone } from '@/features/pitch/notes';

import { SEMITONE_TOLERANCE } from './constants';

function pitchSimilarity(refHz: number, userHz: number): number {
  const refSemi = freqToSemitone(refHz);
  const userSemi = freqToSemitone(userHz);
  let diff = Math.abs(refSemi - userSemi) % 12;
  if (diff > 6) {
    diff = 12 - diff;
  }
  return Math.max(0, 1 - diff / SEMITONE_TOLERANCE);
}

export class PitchScoring {
  totalSingable: number;
  earned = 0;
  lastTime = 0;
  private readonly contributions: { start: number; end: number; earned: number }[] = [];

  constructor(totalSingable: number) {
    this.totalSingable = Math.max(0.5, totalSingable);
  }

  private rewind(currentTime: number): void {
    while (
      this.contributions.length > 0 &&
      this.contributions[this.contributions.length - 1].start >= currentTime
    ) {
      this.earned -= this.contributions.pop()?.earned ?? 0;
    }

    const contribution = this.contributions.at(-1);
    if (contribution && contribution.end > currentTime) {
      const kept =
        contribution.earned *
        ((currentTime - contribution.start) / (contribution.end - contribution.start));
      this.earned -= contribution.earned - kept;
      contribution.end = currentTime;
      contribution.earned = kept;
    }
    this.lastTime = currentTime;
  }

  seek(currentTime: number): void {
    this.rewind(currentTime);
  }

  accumulate(
    currentTime: number,
    refPitch: number | null,
    userPitch: number | null,
    tempo: number,
  ): void {
    if (currentTime < this.lastTime) {
      this.rewind(currentTime);
    }

    const dt = Math.min(0.1 * tempo, Math.max(0, currentTime - this.lastTime));
    this.lastTime = currentTime;
    if (refPitch !== null && userPitch !== null && dt > 0) {
      const earned = pitchSimilarity(refPitch, userPitch) * dt;
      this.earned += earned;
      this.contributions.push({ start: currentTime - dt, end: currentTime, earned });
    }
  }

  score(): number {
    return Math.round(Math.min(1000, Math.max(0, (this.earned / this.totalSingable) * 1000)));
  }
}
