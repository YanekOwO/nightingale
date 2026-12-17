import { PITCH_WINDOW_SAMPLES } from '@/features/pitch/constants';
import { createPitchDetector, detectPitchFromSamples } from '@/features/pitch/detection';
import { freqToSemitone } from '@/features/pitch/notes';
import type { ReferenceNote, ReferencePitchTrack } from '@/features/pitch/types';

const MIN_GUIDE_NOTE_SECONDS = 0.1;
const MAX_GUIDE_GAP_SECONDS = 0.16;

type PitchSampleRun = {
  start: number;
  end: number;
  semitone: number;
};

function buildPitchRuns(track: ReferencePitchTrack, start: number, end: number): PitchSampleRun[] {
  const firstHz = track.pitches[start];
  if (firstHz === null) {
    return [];
  }

  const runs: PitchSampleRun[] = [];
  let current = Math.round(freqToSemitone(firstHz));
  let currentStart = start;

  for (let index = start + 1; index < end; index++) {
    const hz = track.pitches[index];
    const detected = hz === null ? current : Math.round(freqToSemitone(hz));
    if (detected === current) {
      continue;
    }

    runs.push({ start: currentStart, end: index, semitone: current });
    current = detected;
    currentStart = index;
  }

  runs.push({ start: currentStart, end, semitone: current });
  return runs;
}

function dominantSemitone(runs: readonly PitchSampleRun[]): number {
  const durations = new Map<number, number>();
  let dominant = runs[0].semitone;
  let dominantDuration = 0;

  for (const run of runs) {
    const duration = (durations.get(run.semitone) ?? 0) + run.end - run.start;
    durations.set(run.semitone, duration);
    if (duration > dominantDuration) {
      dominant = run.semitone;
      dominantDuration = duration;
    }
  }
  return dominant;
}

function simplifyPitchRegion(
  track: ReferencePitchTrack,
  start: number,
  end: number,
): ReferenceNote[] {
  const runs = buildPitchRuns(track, start, end);
  const minimumSamples = Math.max(2, Math.ceil(MIN_GUIDE_NOTE_SECONDS / track.intervalSec));
  const stableRuns: PitchSampleRun[] = [];

  for (const run of runs) {
    if (run.end - run.start < minimumSamples) {
      continue;
    }
    const previous = stableRuns.at(-1);
    if (previous?.semitone === run.semitone) {
      previous.end = run.end;
    } else {
      stableRuns.push({ ...run });
    }
  }

  if (stableRuns.length === 0) {
    return [
      {
        start: start * track.intervalSec,
        end: end * track.intervalSec,
        semitone: dominantSemitone(runs),
      },
    ];
  }

  let noteStart = start;
  return stableRuns.map((run, index) => {
    const next = stableRuns.at(index + 1);
    const noteEnd = next ? Math.floor((run.end + next.start) / 2) : end;
    const note = {
      start: noteStart * track.intervalSec,
      end: noteEnd * track.intervalSec,
      semitone: run.semitone,
    };
    noteStart = noteEnd;
    return note;
  });
}

export function segmentPitchTrack(track: ReferencePitchTrack): ReferenceNote[] {
  const notes: ReferenceNote[] = [];
  const maximumGapSamples = Math.max(1, Math.ceil(MAX_GUIDE_GAP_SECONDS / track.intervalSec));
  let regionStart: number | null = null;
  let lastVoiced = 0;

  for (let index = 0; index <= track.pitches.length; index++) {
    const voiced = index < track.pitches.length && track.pitches[index] !== null;
    if (voiced) {
      regionStart ??= index;
      lastVoiced = index;
      continue;
    }
    if (
      regionStart === null ||
      (index < track.pitches.length && index - lastVoiced < maximumGapSamples)
    ) {
      continue;
    }

    notes.push(...simplifyPitchRegion(track, regionStart, lastVoiced + 1));
    regionStart = null;
  }

  return notes;
}

export function analyzeReferencePitches(
  vocals: AudioBuffer,
  signal: AbortSignal,
): Promise<ReferencePitchTrack | null> {
  const sampleRate = vocals.sampleRate;
  const hop = PITCH_WINDOW_SAMPLES / 2;
  const intervalSec = hop / sampleRate;
  const pitches: (number | null)[] = [];
  const track = { pitches, intervalSec, singableTime: 0 };
  if (vocals.numberOfChannels === 0) {
    return Promise.resolve(track);
  }

  const channel = vocals.getChannelData(0);
  const detector = createPitchDetector();
  const window = new Float32Array(PITCH_WINDOW_SAMPLES);
  let voicedFrames = 0;
  let offset = 0;

  return new Promise((resolve, reject) => {
    const analyzeChunk = () => {
      if (signal.aborted) {
        resolve(null);
        return;
      }
      try {
        const end = Math.min(channel.length - PITCH_WINDOW_SAMPLES + 1, offset + hop * 32);
        for (; offset < end; offset += hop) {
          window.set(channel.subarray(offset, offset + PITCH_WINDOW_SAMPLES));
          const pitch = detectPitchFromSamples(detector, window, sampleRate);
          pitches.push(pitch);
          if (pitch !== null) {
            voicedFrames++;
          }
        }
        if (offset + PITCH_WINDOW_SAMPLES <= channel.length) {
          setTimeout(analyzeChunk, 0);
        } else {
          resolve({
            pitches,
            intervalSec,
            singableTime: voicedFrames * intervalSec,
          });
        }
      } catch (error) {
        reject(error);
      }
    };
    analyzeChunk();
  });
}

export function referencePitchAt(track: ReferencePitchTrack, timeSec: number): number | null {
  if (timeSec < 0) {
    return null;
  }
  return track.pitches[Math.floor(timeSec / track.intervalSec)] ?? null;
}
