import { useCallback, useEffect, useId, useRef, useState } from 'react';

import { useMicCapture, useMicPitch } from '@/features/microphone/hooks/use-mic-pitch';
import { PitchHistory } from '@/features/pitch/history';
import type { PitchPoint } from '@/features/pitch/types';
import { useLatestRef } from '@/shared/hooks/use-latest-ref';

type MonitorClock = { elapsedSec: number; startedAtSec: number | null };

const CAPTURE_OPTIONS = { emit_audio: false };

function elapsedTime(clock: MonitorClock, nowSec: number): number {
  return clock.elapsedSec + (clock.startedAtSec === null ? 0 : nowSec - clock.startedAtSec);
}

export function useVocalMonitor(preferredMic: string | null) {
  const instanceId = useId();
  const [attempt, setAttempt] = useState(0);
  const [running, setRunning] = useState(false);
  const [selectedInput, setSelectedInput] = useState<string | null | undefined>(undefined);
  const selectedMicId = selectedInput === undefined ? preferredMic : selectedInput;
  const captureId = `vocal-monitor-${instanceId}-${attempt}`;
  const capture = useMicCapture({
    captureId,
    deviceId: selectedMicId,
    enabled: running,
    options: CAPTURE_OPTIONS,
  });
  const { measurement } = useMicPitch(captureId, running && capture.active, selectedMicId);
  const measurementRef = useLatestRef(measurement);
  const historyRef = useRef(new PitchHistory());
  const lastObservationRef = useRef(0);
  const clockRef = useRef<MonitorClock>({ elapsedSec: 0, startedAtSec: null });
  const [view, setView] = useState<{ timeSec: number; points: readonly PitchPoint[] }>({
    timeSec: 0,
    points: [],
  });

  useEffect(() => {
    if (!running || !capture.active) {
      return undefined;
    }

    const clock = clockRef.current;
    const history = historyRef.current;
    clock.startedAtSec = performance.now() / 1000;
    history.breakAt(clock.elapsedSec);
    lastObservationRef.current = clock.startedAtSec;
    const tick = () => {
      const timeSec = elapsedTime(clock, performance.now() / 1000);
      const current = measurementRef.current;
      if (current !== null && current.observedAtSec > lastObservationRef.current) {
        lastObservationRef.current = current.observedAtSec;
        history.push({
          timeSec: elapsedTime(clock, current.observedAtSec),
          hz: current.hz,
        });
      } else if (current === null) {
        history.breakAt(timeSec);
      }
      setView({ timeSec, points: history.snapshot() });
    };
    const timer = window.setInterval(tick, 33);

    return () => {
      window.clearInterval(timer);
      clock.elapsedSec = elapsedTime(clock, performance.now() / 1000);
      clock.startedAtSec = null;
      history.breakAt(clock.elapsedSec);
      setView({ timeSec: clock.elapsedSec, points: history.snapshot() });
    };
  }, [capture.active, measurementRef, running]);

  const clear = useCallback(() => {
    const clock = clockRef.current;
    clock.elapsedSec = 0;
    if (clock.startedAtSec !== null) {
      clock.startedAtSec = performance.now() / 1000;
    }
    lastObservationRef.current = performance.now() / 1000;
    historyRef.current.reset();
    setView({ timeSec: 0, points: [] });
  }, []);

  const selectMic = useCallback(
    (deviceId: string | null) => {
      setSelectedInput(deviceId);
      clear();
    },
    [clear],
  );

  const start = useCallback(() => {
    setAttempt((previous) => previous + 1);
    setRunning(true);
  }, []);
  const stop = useCallback(() => setRunning(false), []);

  return {
    ...view,
    running,
    active: capture.active,
    noSignal: capture.active && view.timeSec > 0.5 && measurement === null,
    error: capture.error,
    measurement,
    selectedMicId,
    selectMic,
    start,
    stop,
    clear,
  };
}
