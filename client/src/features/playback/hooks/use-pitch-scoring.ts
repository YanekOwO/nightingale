import { useEffect, useMemo, useState } from 'react';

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
import { PitchScoring } from '@/features/playback/lib/pitch/state';
import { MAX_PLAYBACK_TEMPO, MIN_PLAYBACK_TEMPO } from '@/features/playback/lib/tempo';
import { useLatestRef } from '@/shared/hooks/use-latest-ref';

export type PitchScoringSource = {
  isReady: boolean;
  reference: PitchReference;
  initialTempo: number;
  tempo: number;
  getTempo: () => number;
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
  initialTempo: number;
  tempo: number;
};

function updateCaptureSession(
  feedback: PitchFeedback,
  session: object,
  input: Pick<TickInput, 'time' | 'comparisonTime' | 'measurement'>,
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
  const { time, comparisonTime, measurement, track, initialTempo, tempo } = input;
  const userPitch = observedPitch(feedback, measurement);
  const referencePitch =
    track === null ? null : referencePitchAt(track, comparisonTime / initialTempo);
  feedback.scoring.accumulate(time, referencePitch, userPitch, tempo);
  if (measurement === null || measurement.observedAtSec !== feedback.lastObservation) {
    feedback.history.push({ timeSec: comparisonTime, hz: userPitch });
    feedback.lastObservation = measurement?.observedAtSec ?? null;
  }
}

export function usePitchScoring(
  {
    isReady,
    reference,
    initialTempo,
    tempo,
    getTempo,
    getCurrentTime,
    subscribe,
  }: PitchScoringSource,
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
  const [songPoints, setSongPoints] = useState<readonly PitchPoint[]>([]);
  const [songTimeSec, setSongTimeSec] = useState(0);
  const [score, setScore] = useState(0);
  const track = reference.status === 'available' ? reference.track : null;

  useEffect(() => {
    if (!isReady) {
      return undefined;
    }

    const feedback: PitchFeedback = {
      history: new PitchHistory(
        30 * MAX_PLAYBACK_TEMPO,
        (1600 * MAX_PLAYBACK_TEMPO) / MIN_PLAYBACK_TEMPO,
      ),
      scoring: new PitchScoring((track?.singableTime ?? 1) * initialTempo),
      lastObservation: null,
      awaitingObservation: true,
      captureSession: captureSessionRef.current,
    };
    feedback.scoring.seek(getCurrentTime() * getTempo());
    const run: TimeSubscriber = (playbackTime, event) => {
      const currentTempo = getTempo();
      const time = playbackTime * currentTempo;
      const comparisonTime = Math.max(0, playbackTime - latencyRef.current) * currentTempo;
      const sample = measurementRef.current;
      setSongTimeSec(comparisonTime);

      const sessionChanged = updateCaptureSession(feedback, captureSessionRef.current, {
        time,
        comparisonTime,
        measurement: sample,
      });
      if (event === 'tick' && !sessionChanged) {
        recordTick(feedback, {
          time,
          comparisonTime,
          measurement: sample,
          track,
          initialTempo,
          tempo: currentTempo,
        });
      } else {
        feedback.history.seek(comparisonTime);
        feedback.scoring.seek(time);
        feedback.lastObservation = sample?.observedAtSec ?? null;
        feedback.awaitingObservation = true;
      }

      setSongPoints(feedback.history.snapshot());
      setScore(feedback.scoring.score());
    };

    return subscribe(run);
  }, [
    captureSessionRef,
    getCurrentTime,
    getTempo,
    initialTempo,
    isReady,
    latencyRef,
    measurementRef,
    subscribe,
    track,
  ]);

  const monitorPoints = useMemo(
    () => songPoints.map((point) => ({ ...point, timeSec: point.timeSec / tempo })),
    [songPoints, tempo],
  );

  return {
    monitorPoints,
    currentTimeSec: songTimeSec / tempo,
    score: track === null ? null : score,
  };
}
