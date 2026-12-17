import type { PitchPoint } from './types';

const HISTORY_SECONDS = 30;
const MAX_POINTS = 1600;

export class PitchHistory {
  private points: PitchPoint[] = [];

  constructor(
    private readonly historySeconds = HISTORY_SECONDS,
    private readonly maxPoints = MAX_POINTS,
  ) {}

  push(point: PitchPoint): void {
    if (!Number.isFinite(point.timeSec)) {
      return;
    }
    const previous = this.points.at(-1);
    if (previous !== undefined && point.timeSec < previous.timeSec) {
      this.seek(point.timeSec);
    }
    this.points.push(point);
    const cutoff = point.timeSec - this.historySeconds;
    while (this.points.length > this.maxPoints || (this.points[0]?.timeSec ?? cutoff) < cutoff) {
      this.points.shift();
    }
  }

  breakAt(timeSec: number): void {
    this.push({ timeSec, hz: null });
  }

  seek(timeSec: number): void {
    this.points = this.points.filter((point) => point.timeSec < timeSec);
    this.breakAt(timeSec);
  }

  reset(): void {
    this.points = [];
  }

  snapshot(): PitchPoint[] {
    return [...this.points];
  }
}
