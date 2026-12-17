import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { preparePlaybackTempo } from '@/bridge/playback-tempo';
import type { AudioPlayer } from '@/features/playback/hooks/use-audio-player';
import {
  MAX_PLAYBACK_TEMPO,
  MIN_PLAYBACK_TEMPO,
  PLAYBACK_TEMPO_STEP,
} from '@/features/playback/lib/tempo';
import { t } from '@/i18n';
import { useLatestRef } from '@/shared/hooks/use-latest-ref';
import type { Song } from '@/types/Song';

type TempoChange = {
  phase: 'preparing' | 'ready';
  controller: AbortController;
  resume: boolean;
};

function sessionTempoSettings(song: Song) {
  const key = song.override_key ?? song.key;
  const tempoAvailable =
    song.is_analyzed &&
    song.usdx === null &&
    song.transcript_source !== 'Usdx' &&
    key !== null &&
    key !== '' &&
    !(song.no_stems && song.path.toLowerCase().endsWith('.nge'));
  return {
    fileHash: song.file_hash,
    key,
    keyOffset: song.key_offset,
    initialTempo: song.tempo,
    tempoAvailable,
  };
}

function sessionIsActive(audio: AudioPlayer, paused: boolean): boolean {
  return audio.isReady && !audio.isFinished && (audio.isPlaying || paused);
}

export function usePlaybackTempo(song: Song, audio: AudioPlayer, paused: boolean) {
  const [settings] = useState(() => sessionTempoSettings(song));
  const [tempo, setTempo] = useState(settings.initialTempo);
  const [change, setChange] = useState<TempoChange | null>(null);
  const tempoRef = useRef(tempo);
  const operationRef = useRef<AbortController | null>(null);
  const audioRef = useLatestRef(audio);
  const pausedRef = useLatestRef(paused);

  const getTempo = useCallback(() => tempoRef.current, []);
  const isChangingTempoNow = useCallback(() => operationRef.current !== null, []);
  const cancelTempoChange = useCallback(() => {
    operationRef.current?.abort();
    operationRef.current = null;
  }, []);

  useEffect(() => cancelTempoChange, [cancelTempoChange]);

  const prepareTempo = useCallback(
    async (targetTempo: number, key: string) => {
      const controller = new AbortController();
      operationRef.current = controller;
      const player = audioRef.current;
      const resume = player.isPlaying;
      const previousTempo = tempoRef.current;
      player.pause();
      const position = player.getCurrentTime();
      setChange({ phase: 'preparing', controller, resume });

      try {
        const prepared = await preparePlaybackTempo({
          fileHash: settings.fileHash,
          key,
          keyOffset: settings.keyOffset,
          tempo: targetTempo,
        });
        controller.signal.throwIfAborted();
        const buffers = await player.prepareReplacement(prepared.audioPaths, controller.signal);
        controller.signal.throwIfAborted();
        const timelineScale = previousTempo / prepared.tempo;
        if (!player.commitReplacement(buffers, position * timelineScale, timelineScale)) {
          controller.abort();
          operationRef.current = null;
          setChange(null);
          return;
        }
        tempoRef.current = prepared.tempo;
        setTempo(prepared.tempo);
        setChange({ phase: 'ready', controller, resume });
      } catch (error: unknown) {
        if (controller.signal.aborted) {
          return;
        }
        controller.abort();
        operationRef.current = null;
        setChange(null);
        toast.error(
          t('playback.tempo.failed', {
            error: error instanceof Error ? error.message : String(error),
          }),
        );
        if (resume) {
          player.resume();
        }
      }
    },
    [audioRef, settings],
  );

  useEffect(() => {
    if (change?.phase !== 'ready') {
      return undefined;
    }
    const frame = requestAnimationFrame(() => {
      if (change.controller.signal.aborted) {
        return;
      }
      audioRef.current.notifyTempoChange();
      operationRef.current = null;
      setChange(null);
      if (change.resume) {
        audioRef.current.resume();
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [audioRef, change]);

  const changeTempo = useCallback(
    (delta: -1 | 1) => {
      const player = audioRef.current;
      if (
        operationRef.current !== null ||
        !settings.tempoAvailable ||
        settings.key === null ||
        !sessionIsActive(player, pausedRef.current)
      ) {
        return;
      }
      const next = Math.min(
        MAX_PLAYBACK_TEMPO,
        Math.max(
          MIN_PLAYBACK_TEMPO,
          Math.round((tempoRef.current + delta * PLAYBACK_TEMPO_STEP) * 10) / 10,
        ),
      );
      if (next !== tempoRef.current) {
        void prepareTempo(next, settings.key);
      }
    },
    [audioRef, pausedRef, prepareTempo, settings],
  );

  return {
    tempo,
    initialTempo: settings.initialTempo,
    tempoAvailable: settings.tempoAvailable,
    isChangingTempo: change !== null,
    getTempo,
    isChangingTempoNow,
    changeTempo,
    cancelTempoChange,
  };
}
