import { useEffect, useState } from 'react';

import { PitchHistory } from '@/features/pitch/history';
import { referencePitchAt } from '@/features/pitch/reference';
import type {
  PitchMeasurement,
  PitchPoint,
  PitchReference,
  ReferencePitchTrack,
} from '@/features/pitch/types';
import type { TimeSubscriber } from '@/features/playback/hooks/use-audio-player';
import {
  DEFAULT_MIC_LATENCY_COMPENSATION_SEC,
  MAX_MIC_LATENCY_COMPENSATION_SEC,
  MIN_MIC_LATENCY_COMPENSATION_SEC,
} from '@/features/playback/lib/pitch/constants';
import { PitchScoring, pitchSimilarity } from '@/features/playback/lib/pitch/state';
import { useLatestRef } from '@/shared/hooks/use-latest-ref';

export type PitchScoringSource = {
  isReady: boolean;
  reference: PitchReference;
  getCurrentTime: () => number;
  subscribe: (fn: TimeSubscriber) => () => void;
};

type PitchFeedback = {
  history: PitchHistory;
  scoring: PitchScoring;
  lastObservation: number | null;
  awaitingObservation: boolean;
  captureSession: object;
};

type TickInput = {
  time: number;
  comparisonTime: number;
  measurement: PitchMeasurement | null;
  track: ReferencePitchTrack | null;
};

function updateCaptureSession(
  feedback: PitchFeedback,
  session: object,
  input: Omit<TickInput, 'track'>,
): boolean {
  if (feedback.captureSession === session) {
    return false;
  }
  feedback.captureSession = session;
  feedback.history.breakAt(input.comparisonTime);
  feedback.scoring.seek(input.time);
  feedback.lastObservation = input.measurement?.observedAtSec ?? null;
  feedback.awaitingObservation = true;
  return true;
}

function observedPitch(
  feedback: PitchFeedback,
  measurement: PitchMeasurement | null,
): number | null {
  if (measurement !== null && measurement.observedAtSec !== feedback.lastObservation) {
    feedback.awaitingObservation = false;
  }
  return feedback.awaitingObservation ? null : (measurement?.hz ?? null);
}

function recordTick(feedback: PitchFeedback, input: TickInput): void {
  const { time, comparisonTime, measurement, track } = input;
  const userPitch = observedPitch(feedback, measurement);
  const referencePitch = track === null ? null : referencePitchAt(track, comparisonTime);
  const similarity =
    referencePitch !== null && userPitch !== null ? pitchSimilarity(referencePitch, userPitch) : 0;
  feedback.scoring.accumulate(time, referencePitch, userPitch, similarity);
  if (measurement === null || measurement.observedAtSec !== feedback.lastObservation) {
    feedback.history.push({ timeSec: comparisonTime, hz: userPitch });
    feedback.lastObservation = measurement?.observedAtSec ?? null;
  }
}

export function usePitchScoring(
  { isReady, reference, getCurrentTime, subscribe }: PitchScoringSource,
  measurement: PitchMeasurement | null,
  latencyCompensationSec = DEFAULT_MIC_LATENCY_COMPENSATION_SEC,
  captureSession: object,
) {
  const measurementRef = useLatestRef(measurement);
  const captureSessionRef = useLatestRef(captureSession);
  const latencyRef = useLatestRef(
    Math.min(
      MAX_MIC_LATENCY_COMPENSATION_SEC,
      Math.max(MIN_MIC_LATENCY_COMPENSATION_SEC, latencyCompensationSec),
    ),
  );
  const [monitorPoints, setMonitorPoints] = useState<readonly PitchPoint[]>([]);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [score, setScore] = useState(0);
  const track = reference.status === 'available' ? reference.track : null;

  useEffect(() => {
    if (!isReady) {
      return undefined;
    }

    const feedback: PitchFeedback = {
      history: new PitchHistory(),
      scoring: new PitchScoring(track?.singableTime ?? 1),
      lastObservation: null,
      awaitingObservation: true,
      captureSession: captureSessionRef.current,
    };
    feedback.scoring.seek(getCurrentTime());
    const run: TimeSubscriber = (time, event) => {
      const comparisonTime = Math.max(0, time - latencyRef.current);
      const sample = measurementRef.current;
      setCurrentTimeSec(comparisonTime);

      const sessionChanged = updateCaptureSession(feedback, captureSessionRef.current, {
        time,
        comparisonTime,
        measurement: sample,
      });
      if (event === 'tick' && !sessionChanged) {
        recordTick(feedback, { time, comparisonTime, measurement: sample, track });
      } else {
        feedback.history.seek(comparisonTime);
        feedback.scoring.seek(time);
        feedback.lastObservation = sample?.observedAtSec ?? null;
        feedback.awaitingObservation = true;
      }

      setMonitorPoints(feedback.history.snapshot());
      setScore(feedback.scoring.score());
    };

    return subscribe(run);
  }, [captureSessionRef, getCurrentTime, isReady, latencyRef, measurementRef, subscribe, track]);

  return { monitorPoints, currentTimeSec, score: track === null ? null : score };
}
