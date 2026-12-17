import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';

import {
  microphoneAdapter,
  type MicCaptureOptions,
  type MicrophoneAdapter,
} from '@/bridge/microphone';
import { useMicSamples } from '@/features/microphone/hooks/use-mic-samples';
import { SampleRing } from '@/features/microphone/lib/sample-ring';
import { PITCH_STALE_SECONDS, PITCH_WINDOW_SAMPLES } from '@/features/pitch/constants';
import { createPitchDetector, detectPitch } from '@/features/pitch/detection';
import type { PitchMeasurement } from '@/features/pitch/types';
import { t } from '@/i18n';

const PITCH_TICK_MS = 33;

function newInputBuffer() {
  return {
    ring: new SampleRing(PITCH_WINDOW_SAMPLES * 2),
    sampleRate: 0,
    receivedAt: -Infinity,
    revision: 0,
  };
}

export function useMicPitch(
  captureId: string,
  enabled: boolean,
  captureSessionKey: string | null = null,
) {
  const session = useMemo(
    () => ({ captureId, captureSessionKey, enabled }),
    [captureId, captureSessionKey, enabled],
  );
  const [reading, setReading] = useState<{
    session: typeof session;
    measurement: PitchMeasurement | null;
  } | null>(null);
  const measurement = reading?.session === session ? reading.measurement : null;
  const inputRef = useRef<ReturnType<typeof newInputBuffer> | null>(null);

  useMicSamples(
    captureId,
    (frame) => {
      const input = inputRef.current;
      if (input === null) {
        return;
      }
      if (input.sampleRate !== frame.sample_rate) {
        input.ring.reset();
      }
      input.sampleRate = frame.sample_rate;
      input.ring.push(frame.samples);
      input.receivedAt = performance.now() / 1000;
      input.revision += 1;
    },
    enabled,
  );

  useEffect(() => {
    if (!session.enabled) {
      inputRef.current = null;
      return undefined;
    }

    const input = newInputBuffer();
    inputRef.current = input;
    const detector = createPitchDetector();
    const samples = new Float32Array(PITCH_WINDOW_SAMPLES);
    let processedRevision = 0;
    const tick = () => {
      if (performance.now() / 1000 - input.receivedAt > PITCH_STALE_SECONDS) {
        setReading({ session, measurement: null });
        return;
      }
      if (input.revision === processedRevision || !input.ring.readMostRecent(samples)) {
        return;
      }
      processedRevision = input.revision;
      setReading({
        session,
        measurement: {
          ...detectPitch(detector, samples, input.sampleRate),
          observedAtSec: input.receivedAt,
        },
      });
    };
    const timer = setInterval(tick, PITCH_TICK_MS);
    return () => {
      clearInterval(timer);
      inputRef.current = null;
    };
  }, [session]);

  return {
    session,
    latestPitch: enabled ? (measurement?.hz ?? null) : null,
    measurement: enabled ? measurement : null,
    active: enabled,
    error: null,
  };
}

type MicCaptureInput = {
  captureId: string;
  deviceId: string | null;
  enabled: boolean;
  options: MicCaptureOptions;
};

type CaptureRequest = { captureId: string; deviceId: string | null; enabled: boolean };

type CaptureStatus = {
  request: CaptureRequest;
  active: boolean;
  error: string | null;
};

const errorMessage = (cause: unknown): string =>
  cause instanceof Error ? cause.message : String(cause);

export function useMicCapture(
  { captureId, deviceId, enabled, options }: MicCaptureInput,
  adapter: MicrophoneAdapter = microphoneAdapter,
) {
  const request = useMemo(() => ({ captureId, deviceId, enabled }), [captureId, deviceId, enabled]);
  const [status, setStatus] = useState<CaptureStatus | null>(null);

  useEffect(() => {
    if (!request.enabled) {
      return undefined;
    }
    const controller = new AbortController();
    const initial: CaptureStatus = { request, active: false, error: null };
    void (async () => {
      try {
        await adapter.startCapture(request.captureId, request.deviceId, { emit_audio: false });
        if (!controller.signal.aborted) {
          setStatus({ ...initial, active: true });
        }
      } catch (cause) {
        if (!controller.signal.aborted) {
          setStatus({ ...initial, error: errorMessage(cause) });
        }
      }
    })();
    return () => {
      controller.abort();
      void (async () => {
        try {
          await adapter.stopCapture(request.captureId);
        } catch (cause) {
          toast.error(t('microphone.stopError', { error: errorMessage(cause) }));
        }
      })();
    };
  }, [adapter, request]);

  const matches = enabled && status?.request === request;
  const active = matches && status.active;
  useEffect(() => {
    if (!active) {
      return undefined;
    }
    const controller = new AbortController();
    void (async () => {
      try {
        await adapter.setMonitoring(request.captureId, options.emit_audio);
      } catch (cause) {
        if (!controller.signal.aborted) {
          setStatus({ request, active: true, error: errorMessage(cause) });
        }
      }
    })();
    return () => {
      controller.abort();
    };
  }, [active, adapter, request, options.emit_audio]);

  return { active, error: matches ? status.error : null };
}
