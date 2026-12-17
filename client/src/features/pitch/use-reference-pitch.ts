import { useEffect, useState } from 'react';

import { analyzeReferencePitches, segmentPitchTrack } from '@/features/pitch/reference';
import type { PitchReference } from '@/features/pitch/types';

export function useReferencePitch(
  isReady: boolean,
  getVocalsBuffer: () => AudioBuffer | null,
): PitchReference {
  const [reference, setReference] = useState<PitchReference>({ status: 'loading' });

  useEffect(() => {
    if (!isReady) {
      return undefined;
    }
    const vocals = getVocalsBuffer();
    const controller = new AbortController();
    const analysis =
      vocals === null ? Promise.resolve(null) : analyzeReferencePitches(vocals, controller.signal);
    void analysis
      .then((track) => {
        if (controller.signal.aborted) {
          return undefined;
        }
        setReference(
          track !== null && track.singableTime > 0
            ? { status: 'available', track, notes: segmentPitchTrack(track) }
            : { status: 'unavailable' },
        );
        return undefined;
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setReference({
            status: 'failed',
            error: error instanceof Error ? error.message : String(error),
          });
        }
      });

    return () => controller.abort();
  }, [getVocalsBuffer, isReady]);

  return reference;
}
