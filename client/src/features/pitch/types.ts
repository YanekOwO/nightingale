export type PitchMeasurement = {
  hz: number | null;
  clarity: number;
  rms: number;
  observedAtSec: number;
};

export type PitchPoint = { timeSec: number; hz: number | null };

export type ReferencePitchTrack = {
  pitches: (number | null)[];
  intervalSec: number;
  singableTime: number;
};

export type ReferenceNote = { start: number; end: number; semitone: number };

export type PitchReference =
  | { status: 'loading' }
  | { status: 'unavailable' }
  | { status: 'failed'; error: string }
  | { status: 'available'; track: ReferencePitchTrack; notes: readonly ReferenceNote[] };

export type PianoRollSeries = {
  id: string;
  label: string;
  color: string;
  points: readonly PitchPoint[];
  measurement: PitchMeasurement | null;
};
