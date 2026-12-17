/**
 * Loads the transcript for the current track and normalizes segments for display.
 */

import { useEffect, useMemo, useState } from 'react';

import { loadTranscript } from '@/bridge/playback';
import { splitLongSegments } from '@/features/playback/utils/transcript-segments';
import { t } from '@/i18n';
import type { Segment, Transcript } from '@/types/Transcript';

export function usePlaybackTranscript(fileHash: string, tempoRatio: number) {
  const [initialSegments, setInitialSegments] = useState<Segment[]>([]);
  const [transcriptSource, setTranscriptSource] = useState('generated');
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    void loadTranscript(fileHash)
      .then((transcript: Transcript) => {
        if (!cancelled) {
          setInitialSegments(splitLongSegments(transcript.segments));
          setTranscriptSource(transcript.source ?? 'generated');
          setIsReady(true);
        }
        return undefined;
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setError(
            t('playback.lyrics.loadError', {
              error: reason instanceof Error ? reason.message : String(reason),
            }),
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [fileHash]);

  const segments = useMemo(
    () =>
      initialSegments.map((segment) => ({
        ...segment,
        start: segment.start * tempoRatio,
        end: segment.end * tempoRatio,
        words: segment.words.map((word) => ({
          ...word,
          start: word.start * tempoRatio,
          end: word.end * tempoRatio,
        })),
      })),
    [initialSegments, tempoRatio],
  );

  return { segments, transcriptSource, isReady, error };
}
