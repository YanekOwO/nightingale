import { useCallback, useRef, useState } from 'react';
import { toast } from 'sonner';

import type { AudioPlayer } from '@/features/playback/hooks/use-audio-player';
import { t } from '@/i18n';
import { useLatestRef } from '@/shared/hooks/use-latest-ref';

const MIN_LOOP_SONG_SECONDS = 0.25;

export type PlaybackLoop =
  | { kind: 'off' }
  | { kind: 'start'; start: number }
  | { kind: 'active'; start: number; end: number };

type PlaybackLoopOptions = {
  audio: AudioPlayer;
  paused: boolean;
  getTempo: () => number;
  isChangingTempoNow: () => boolean;
};

function reportLoopError(error: unknown): void {
  toast.error(
    t('playback.loop.failed', {
      error: error instanceof Error ? error.message : String(error),
    }),
  );
}

export function usePlaybackLoop({
  audio,
  paused,
  getTempo,
  isChangingTempoNow,
}: PlaybackLoopOptions) {
  const [loop, setLoop] = useState<PlaybackLoop>({ kind: 'off' });
  const loopRef = useRef<PlaybackLoop>(loop);
  const audioRef = useLatestRef(audio);
  const pausedRef = useLatestRef(paused);

  const updateLoop = useCallback((next: PlaybackLoop) => {
    loopRef.current = next;
    setLoop(next);
  }, []);

  const canChangeLoop = useCallback(() => {
    const player = audioRef.current;
    return (
      !isChangingTempoNow() &&
      player.isReady &&
      !player.isFinished &&
      (player.isPlaying || pausedRef.current)
    );
  }, [audioRef, isChangingTempoNow, pausedRef]);

  const clearLoop = useCallback(() => {
    if (!canChangeLoop() || loopRef.current.kind === 'off') {
      return;
    }
    try {
      if (loopRef.current.kind === 'active') {
        audioRef.current.setLoop(null);
      }
      updateLoop({ kind: 'off' });
    } catch (error: unknown) {
      reportLoopError(error);
    }
  }, [audioRef, canChangeLoop, updateLoop]);

  const cycleLoop = useCallback(() => {
    if (!canChangeLoop()) {
      return;
    }
    const current = loopRef.current;
    const player = audioRef.current;
    const tempo = getTempo();
    const playbackPosition = Math.max(0, Math.min(player.duration, player.getCurrentTime()));
    const position = playbackPosition * tempo;

    switch (current.kind) {
      case 'off':
        updateLoop({ kind: 'start', start: position });
        return;
      case 'start':
        if (position - current.start < MIN_LOOP_SONG_SECONDS) {
          toast.info(t('playback.loop.invalidEnd'));
          return;
        }
        try {
          player.setLoop(
            { start: current.start / tempo, end: playbackPosition },
            current.start / tempo,
          );
          updateLoop({ kind: 'active', start: current.start, end: position });
        } catch (error: unknown) {
          reportLoopError(error);
        }
        return;
      case 'active':
        clearLoop();
    }
  }, [audioRef, canChangeLoop, clearLoop, getTempo, updateLoop]);

  const jumpToLoopStart = useCallback(() => {
    const current = loopRef.current;
    if (!canChangeLoop() || current.kind === 'off') {
      return;
    }
    audioRef.current.seek(current.start / getTempo());
  }, [audioRef, canChangeLoop, getTempo]);

  const seek = useCallback(
    (time: number) => {
      if (isChangingTempoNow() || !Number.isFinite(time)) {
        return;
      }
      const player = audioRef.current;
      const target = Math.max(0, Math.min(player.duration, time));
      const current = loopRef.current;
      const tempo = getTempo();
      if (
        current.kind === 'active' &&
        (target < current.start / tempo || target >= Math.min(player.duration, current.end / tempo))
      ) {
        try {
          player.setLoop(null, target);
          updateLoop({ kind: 'off' });
        } catch (error: unknown) {
          reportLoopError(error);
        }
      } else {
        player.seek(target);
      }
    },
    [audioRef, getTempo, isChangingTempoNow, updateLoop],
  );

  return { loop, cycleLoop, jumpToLoopStart, clearLoop, seek };
}
